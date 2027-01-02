import { liveMemory } from "../../src/agent/live-memory.ts";
import { createTurn } from "../../src/agent/tools/index.ts";
export async function run(browser, slides, input) {
  const page = await browser.newPage();
  const start = Date.now();
  const moves = [],
    highlights = [],
    steps = [];
  let model, sent;
  const context = {
    slides,
    elapsedSeconds: input.elapsedSeconds,
    recentSlides: [input.start],
    index: input.start - 1,
    navigateTo(i) {
      moves.push(i + 1);
      this.index = i;
    },
    highlight(id) {
      highlights.push(id);
    },
  };
  const memory = input.memory ? liveMemory() : undefined;
  const prompts = input.prompts ?? [input.prompt];
  const turns = [];
  let turn;
  let index = 0;
  let stepStart = 0;
  const outcome = () => ({
    turns,
    end: context.index + 1,
    moves,
    highlights,
    steps,
    model,
    ms: Date.now() - start,
  });
  try {
    if (process.env.VOICE_EVAL_MODEL) {
      // Run the app's SDP handler in the eval process, isolated from the dev server.
      const { POST } = await import("../../src/app/api/voice/route.ts");
      await page.route("http://localhost/api/voice", async (route) => {
        const req = route.request();
        const body = req.postDataBuffer();
        const response = await POST(
          new Request(req.url(), {
            method: "POST",
            headers: {
              "content-type": "application/sdp",
              "content-length": String(body.length),
            },
            body,
          }),
        );
        await route.fulfill({
          status: response.status,
          body: await response.text(),
          contentType: response.headers.get("content-type"),
        });
      });
      await page.route("http://localhost/", (route) =>
        route.fulfill({ contentType: "text/html", body: "<html></html>" }),
      );
      await page.goto("http://localhost/");
    } else await page.goto(process.env.TEST_URL || "http://localhost:3000");
    await page.exposeFunction("plan", (calls, usage, sessionModel) => {
      if (!calls) turn = createTurn("item_demo" + index, memory);
      if (calls) {
        model = sessionModel;
        const result = turn.apply(context, calls);
        steps.push({
          name: calls[0]?.name ?? "missing",
          args: calls[0]?.arguments,
          usage,
          ms: Date.now() - sent,
          error: result.output?.error,
        });
        if (result.finish !== undefined || result.delivery) {
          turns.push({
            trace: result.trace,
            finish: result.finish,
            delivery: result.delivery,
            end: context.index + 1,
            steps: steps.slice(stepStart),
          });
          stepStart = steps.length;
          const playback = input.playbacks?.[index];
          if (result.delivery && playback) {
            memory?.speaking(context);
            memory?.finish(
              playback.interrupted ? undefined : playback.transcript,
            );
          }
          index++;
          return { result };
        }
      }
      sent = Date.now();
      return { response: turn.request(context) };
    });
    const result = await page.evaluate(async (prompts) => {
      let model;
      const peer = new RTCPeerConnection();
      const audio = new AudioContext();
      try {
        const silent = audio.createMediaStreamDestination().stream;
        peer.addTrack(silent.getAudioTracks()[0], silent);
        const channel = peer.createDataChannel("oai-events");
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        const answer = await fetch("/api/voice", {
          method: "POST",
          headers: { "Content-Type": "application/sdp" },
          body: offer.sdp,
        });
        if (!answer.ok) throw Error((await answer.json()).error);
        return await new Promise((resolve, reject) => {
          const send = (data) => channel.send(JSON.stringify(data));
          setTimeout(
            () => reject(Error("Realtime evaluation timed out")),
            35000 * prompts.length,
          );
          let current = 0;
          const begin = async () => {
            send({
              type: "conversation.item.create",
              item: {
                id: "item_demo" + current,
                type: "message",
                role: "user",
                content: [
                  {
                    type: "input_text",
                    text: prompts[current],
                  },
                ],
              },
            });
            send({ type: "response.create", ...(await window.plan(null)) });
          };
          channel.onmessage = async ({ data }) => {
            try {
              const event = JSON.parse(data);
              if (event.type === "error")
                throw Error(event.error.code + " " + event.error.param);
              if (event.type === "session.created") {
                model = event.session.model;
                await begin();
              }
              if (event.type === "response.done") {
                if (event.response.status !== "completed")
                  throw Error("Realtime response " + event.response.status);
                const next = await window.plan(
                  event.response.output.filter(
                    (i) => i.type === "function_call",
                  ),
                  event.response.usage,
                  model,
                );
                if (next.result) {
                  if (++current === prompts.length) resolve(next.result);
                  else await begin();
                } else send({ type: "response.create", ...next });
              }
            } catch (e) {
              reject(e);
            }
          };
          answer
            .text()
            .then((sdp) => peer.setRemoteDescription({ type: "answer", sdp }))
            .catch(reject);
        });
      } finally {
        peer.close();
        await audio.close();
      }
    }, prompts);
    return { ...outcome(), finish: result.finish, delivery: result.delivery };
  } catch (e) {
    return { ...outcome(), failure: e.message };
  } finally {
    await page.close();
  }
}
