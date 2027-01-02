import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(10000);
  page.on("pageerror", console.error);
  await page.goto(process.env.TEST_URL || "http://localhost:3100");
  await page.getByTitle("Saved in this browser").waitFor();
  const popup = page.waitForEvent("popup");
  await page.getByTitle("Present", { exact: true }).click();
  const audience = await popup;
  await page.locator(".live-status.online").waitFor();
  await page.bringToFront();
  // Exercise actual browser WebRTC with a local peer and scripted model events.
  await page.evaluate(() => {
    window.sent = [];
    const original = window.fetch;
    const capture = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async (opts) => {
      const stream = await capture(opts);
      window.testMic = stream.getAudioTracks()[0];
      return stream;
    };
    window.fetch = async (url, opts) => {
      if (url !== "/api/voice") return original(url, opts);
      const peer = new RTCPeerConnection();
      window.testPeer = peer;
      peer.ondatachannel = ({ channel }) => {
        window.emit = (event) => channel.send(JSON.stringify(event));
        channel.onopen = () => window.emit({ type: "session.created" });
        channel.onmessage = ({ data }) => {
          const event = JSON.parse(data);
          window.sent.push(event);
          if (event.type === "response.create") {
            const response = {
              id: "resp" + event.response.metadata.podium,
              metadata: event.response.metadata,
            };
            if (window.delayResponse) {
              window.pending = response;
              return;
            }
            window.emit({ type: "response.created", response });
            if (event.response.tool_choice === "required") {
              const [name, args] = window.calls.shift();
              window.emit({
                type: "response.done",
                response: {
                  ...response,
                  status: "completed",
                  output: [
                    {
                      type: "function_call",
                      call_id: "call_" + response.id,
                      name,
                      arguments: JSON.stringify(args),
                    },
                  ],
                },
              });
              return;
            }
            window.emit({
              type: "output_audio_buffer.started",
              response_id: response.id,
            });
          }
        };
      };
      await peer.setRemoteDescription({ type: "offer", sdp: opts.body });
      const output = new AudioContext().createMediaStreamDestination().stream;
      peer.addTrack(output.getAudioTracks()[0], output);
      await peer.setLocalDescription(await peer.createAnswer());
      if (peer.iceGatheringState !== "complete")
        await new Promise((resolve) => {
          peer.onicegatheringstatechange = () => {
            if (peer.iceGatheringState === "complete") resolve();
          };
        });
      return new Response(peer.localDescription.sdp);
    };
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const say = async (...calls) =>
    page.evaluate((actions) => {
      const item_id = crypto.randomUUID();
      window.calls = actions;
      window.emit({ type: "input_audio_buffer.speech_started", item_id });
      window.emit({ type: "input_audio_buffer.committed", item_id });
    }, calls);
  await button("Start voice").click();
  await page.getByText("Listening", { exact: true }).waitFor();
  await say(["nextSlide", {}], ["standby", {}]);
  await audience.getByText("A shifting landscape").waitFor();
  await page.getByText("Listening", { exact: true }).waitFor();
  await say(
    ["findSlide", { query: "judgment" }],
    ["goToSlide", { number: 4 }],
    ["highlightElement", { elementId: "body" }],
    ["presentSlide", { language: "Taglish", focus: "human judgment" }],
  );
  await audience.locator(".live-highlight").waitFor();
  await button("Take over").waitFor();
  await page.getByText("Speaking", { exact: true }).waitFor();
  await audience.waitForFunction(() => !document.querySelector("audio").paused);
  await page.screenshot({ path: "/tmp/podium-voice.png" });
  await page.evaluate(() =>
    window.emit({
      type: "input_audio_buffer.speech_started",
      item_id: "interrupt",
    }),
  );
  await page.getByText("Listening", { exact: true }).waitFor();
  assert.equal(await audience.locator("audio").evaluate((a) => a.muted), true);
  await page.waitForFunction(() =>
    window.sent.some((e) => e.type === "output_audio_buffer.clear"),
  );
  const events = await page.evaluate(() => window.sent);
  assert.deepEqual(
    events.slice(-3).map((e) => e.type),
    ["response.create", "response.cancel", "output_audio_buffer.clear"],
  );
  assert.ok(
    events.some((e) =>
      e.response?.input.some((i) => i.type === "function_call_output"),
    ),
  );
  assert.match(JSON.stringify(events.at(-3)), /Taglish/);
  assert.match(JSON.stringify(events.at(-3)), /The human advantage/);
  assert.doesNotMatch(JSON.stringify(events), /Describe a decision/);
  await say(["presentSection", { language: "Taglish", focus: "", count: 2 }]);
  await page.getByText("Speaking", { exact: true }).waitFor();
  const finishAudio = () =>
    page.evaluate(() => {
      const last = window.sent
        .filter((e) => e.type === "response.create")
        .at(-1);
      const id = "resp" + last.response.metadata.podium;
      window.emit({
        type: "response.output_audio_transcript.done",
        response_id: id,
        transcript: "Completed on " + id,
      });
      window.emit({
        type: "response.done",
        response: { id, status: "completed" },
      });
      window.emit({ type: "output_audio_buffer.stopped", response_id: id });
    });
  await finishAudio();
  await audience.getByText("Redesigning teamwork").waitFor();
  await page.getByText("Speaking", { exact: true }).waitFor();
  await finishAudio();
  await page.getByText("Listening", { exact: true }).waitFor();
  await say(["previousSlide", {}], ["standby", {}]);
  await audience.getByText("The human advantage").waitFor();
  await page.getByText("Listening", { exact: true }).waitFor();
  const remembered = await page.evaluate(
    () =>
      window.sent.filter((e) => e.response?.tool_choice === "required").at(-1)
        .response.input,
  );
  assert.match(JSON.stringify(remembered), /Completed on/);
  assert.match(JSON.stringify(remembered), /interrupted/);
  await page.evaluate(() => {
    window.delayResponse = true;
  });
  await button("Explain aloud").click();
  await button("Take over").click();
  await page.waitForFunction(() => window.pending);
  await page.evaluate(() =>
    window.emit({ type: "response.created", response: window.pending }),
  );
  await page.waitForFunction(() =>
    window.sent.some(
      (e) =>
        e.type === "response.cancel" && e.response_id === window.pending.id,
    ),
  );
  await button("Mute").click();
  assert.equal(await page.evaluate(() => window.testMic.enabled), false);
  await say(["previousSlide", {}]);
  await button("Unmute").click();
  await button("End voice").click();
  assert.equal(await page.evaluate(() => window.testMic.readyState), "ended");
  await audience.getByText("The human advantage").waitFor();
  await button("Start voice").click();
  await page.getByText("Listening", { exact: true }).waitFor();
  await page.evaluate(() => {
    window.delayResponse = false;
    window.sent = [];
  });
  await say(["standby", {}]);
  await page.waitForFunction(() => window.sent.some((e) => e.response));
  assert.equal(
    await page.evaluate(
      () => window.sent.find((e) => e.response).response.input.length,
    ),
    1,
  );
  await button("Blank screen").click();
  await page.waitForFunction(() => window.testMic.readyState === "ended");
  await button("Resume").click();
  await button("Start voice").click();
  await page.getByText("Listening", { exact: true }).waitFor();
  await button("End").click();
  await page.waitForFunction(() => window.testMic.readyState === "ended");
  console.log("Voice loopback passed");
} finally {
  await browser.close();
}
