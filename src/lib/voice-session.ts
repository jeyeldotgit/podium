import { liveMemory } from "../agent/live-memory";
import { explanation } from "./voice";
import {
  createTurn,
  executeTool,
  type LiveContext,
  type Delivery,
} from "../agent/tools";

export type VoiceState =
  | "Off"
  | "Connecting"
  | "Listening"
  | "Thinking"
  | "Preparing"
  | "Speaking"
  | "Muted";
type Options = {
  context: () => LiveContext;
  trace: (text: string) => void;
  audience: () => Window | null;

  update: (state: VoiceState, message: string) => void;
};
export function startVoice(options: Options) {
  const memory = liveMemory();
  let transcript = "";
  const abort = new AbortController();
  let peer: RTCPeerConnection | undefined;
  let channel: RTCDataChannel | undefined;
  let mic: MediaStream | undefined;
  let remote: MediaStream | undefined;
  let player: HTMLAudioElement | undefined;
  let state: VoiceState = "Connecting";
  let turn: string | undefined;
  let plan: ReturnType<typeof createTurn> | undefined;
  let delivery: Delivery | undefined;
  let serial = 0;
  let active: string | undefined;
  let responseId: string | undefined;
  let generating = false;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const closed = () => abort.signal.aborted;
  function update(value: VoiceState, detail = "") {
    if (closed()) return;
    state = value;
    options.update(state, detail);
  }
  function send(data: object) {
    if (channel?.readyState === "open") channel.send(JSON.stringify(data));
  }
  function close(reason = "") {
    if (closed()) return;
    memory.clear();
    abort.abort();
    clearTimeout(timeout);
    clearTimeout(watchdog);
    window.removeEventListener("pagehide", leave);
    mic?.getTracks().forEach((t) => t.stop());
    channel?.close();
    peer?.close();
    if (player) {
      player.pause();
      player.srcObject = null;
    }
    options.update("Off", reason);
  }
  function leave() {
    close();
  }
  function interrupt() {
    memory.finish();
    transcript = "";
    plan = undefined;
    delivery = undefined;
    if (!active) return;
    active = undefined;
    if (player) player.muted = true;
    clearTimeout(watchdog);
    if (generating && responseId)
      send({ type: "response.cancel", response_id: responseId });
    if (state !== "Thinking") send({ type: "output_audio_buffer.clear" });
    generating = false;
    responseId = undefined;
    update("Listening", "Your turn");
  }
  function stop() {
    turn = undefined;
    interrupt();
  }
  function mute() {
    if (!mic || state === "Connecting") return;
    const resume = state === "Muted";
    stop();
    mic.getAudioTracks().forEach((t) => {
      t.enabled = resume;
    });
    send({ type: "input_audio_buffer.clear" });
    update(resume ? "Listening" : "Muted");
  }
  function request(response: object) {
    const id = String(++serial);
    active = id;
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      if (active !== id) return;
      interrupt();
      update("Listening", "Voice timed out. Try again.");
    }, 60000);
    generating = true;
    responseId = undefined;
    send({
      type: "response.create",
      response: { ...response, metadata: { podium: id } },
    });
    return id;
  }
  function think() {
    if (!plan) return;
    update("Thinking", "Choosing tools…");
    request(plan.request(options.context()));
  }
  function explain() {
    if (state !== "Listening") return;
    turn = undefined;
    options.trace("presentSlide");
    const result = executeTool(
      options.context(),
      "presentSlide",
      JSON.stringify({ language: "Match the slide", focus: "" }),
    );
    if (result.delivery) speak(result.delivery);
  }
  function speak(task: Delivery) {
    const ctx = options.context();
    const speech = explanation(
      ctx.slides[ctx.index],
      task,
      memory.covered(ctx.index + 1),
    );
    if (speech) delivery = task;
    if (!speech) {
      update("Listening", "This slide has no readable text.");
      return;
    }
    if (!remote) {
      update("Listening", "Audio is connecting. Try again.");
      return;
    }
    const audience = options.audience();
    let output: HTMLAudioElement | null = null;
    try {
      if (audience && !audience.closed)
        output = audience.document.querySelector("audio");
    } catch {
      // The audience window may have navigated away. Play locally instead.
    }
    if (player) {
      player.pause();
      player.srcObject = null;
    }
    player = output ?? new Audio();
    player.srcObject = remote;
    player.muted = false;
    memory.speaking(ctx);
    transcript = "";
    const id = request(speech);
    update("Preparing", output ? "Audience audio" : "Presenter audio");
    const selected = player;
    void selected.play().catch(() => {
      if (active !== id || closed()) return;
      interrupt();
      update(
        "Listening",
        output
          ? "Click the audience window to enable sound, then retry."
          : "Click Explain aloud to enable sound.",
      );
    });
  }
  function receive({ data }: MessageEvent<string>) {
    if (closed()) return;
    const e = JSON.parse(data);
    switch (e.type) {
      case "session.created":
        clearTimeout(timeout);
        update("Listening");
        break;
      case "input_audio_buffer.speech_started":
        if (state === "Muted") return;
        interrupt();
        turn = e.item_id;
        break;
      case "input_audio_buffer.committed":
        if (!turn || turn !== e.item_id || state !== "Listening") return;
        turn = undefined;
        plan = createTurn(e.item_id, memory);
        options.trace("");
        think();
        break;
      case "response.created":
        if (active && e.response.metadata?.podium === active)
          responseId = e.response.id;
        else {
          // The presenter interrupted before the server assigned a response ID.
          send({ type: "response.cancel", response_id: e.response.id });
          if (!active) send({ type: "output_audio_buffer.clear" });
        }
        break;
      case "output_audio_buffer.started":
        if (active && delivery && e.response_id === responseId)
          update(
            "Speaking",
            player?.ownerDocument === document
              ? "Presenter audio"
              : "Audience audio",
          );
        break;
      case "response.output_audio_transcript.done":
        if (active && delivery && e.response_id === responseId)
          transcript = e.transcript ?? "";
        break;
      case "response.done":
        if (!active || e.response.id !== responseId) return;
        generating = false;
        if (plan) {
          clearTimeout(watchdog);
          active = undefined;
          responseId = undefined;
          const calls =
            e.response.status === "completed"
              ? e.response.output.filter(
                  (item: { type: string }) => item.type === "function_call",
                )
              : [];
          const result = plan.apply(options.context(), calls);
          options.trace(result.trace);
          if (result.delivery) {
            plan = undefined;
            speak(result.delivery);
          } else if (result.finish !== undefined) {
            plan = undefined;
            update("Listening", result.finish);
          } else think();
          return;
        }
        if (
          e.response.status !== "completed" &&
          e.response.status !== "incomplete"
        ) {
          interrupt();
          update("Listening", "Explanation stopped. Try again.");
        }
        break;
      case "output_audio_buffer.stopped":
      case "output_audio_buffer.cleared":
        if (active && e.response_id === responseId) {
          clearTimeout(watchdog);
          active = undefined;
          responseId = undefined;
          generating = false;
          memory.finish(
            e.type === "output_audio_buffer.stopped" ? transcript : undefined,
          );
          transcript = "";
          const task = delivery;
          delivery = undefined;
          if (
            task &&
            task.count > 1 &&
            e.type === "output_audio_buffer.stopped"
          ) {
            const result = executeTool(options.context(), "nextSlide", "{}");
            if (result.finish === undefined) {
              speak({ ...task, count: task.count - 1 });
              return;
            }
          }
          update("Listening");
        }
        break;
      case "error":
        if (e.error?.code !== "response_cancel_not_active")
          close("Voice error. Check Realtime access and reconnect.");
    }
  }
  async function connect() {
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection)
        return close(
          "Voice needs WebRTC and a microphone on HTTPS or localhost.",
        );
      mic = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (closed()) {
        mic.getTracks().forEach((t) => t.stop());
        return;
      }
      timeout = setTimeout(
        () => close("Voice connection timed out. Try again."),
        22000,
      );
      peer = new RTCPeerConnection();
      peer.ontrack = (e) => {
        remote = e.streams[0] ?? new MediaStream([e.track]);
      };
      peer.onconnectionstatechange = () => {
        if (peer?.connectionState === "failed")
          close("Voice connection lost. Reconnect to continue.");
      };
      const track = mic.getAudioTracks()[0];
      track.onended = () => close("Microphone disconnected.");
      peer.addTrack(track, mic);
      channel = peer.createDataChannel("oai-events");
      channel.onmessage = receive;
      channel.onclose = () => close("Voice session ended.");
      channel.onerror = () => close("Voice connection lost.");
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      const result = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/sdp" },
        body: offer.sdp,
        signal: abort.signal,
      });
      if (!result.ok) {
        close((await result.json()).error || "Voice unavailable.");
        return;
      }
      await peer.setRemoteDescription({
        type: "answer",
        sdp: await result.text(),
      });
    } catch (error) {
      close(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Allow microphone access to use voice."
          : !mic
            ? "Microphone unavailable. Check your device."
            : "Could not connect to voice. Check your network.",
      );
    }
  }
  window.addEventListener("pagehide", leave);
  update("Connecting");
  void connect();
  return { close, stop, mute, explain };
}
