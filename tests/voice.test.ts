import { test } from "node:test";
import assert from "node:assert/strict";
import { explanation } from "../src/lib/voice";
import { sample } from "../src/lib/deck";

import {
  createTurn,
  executeTool,
  toolDefinitions,
  type LiveContext,
} from "../src/agent/tools";
const task = { language: "Taglish", focus: "human judgment", count: 1 };
function context(): LiveContext {
  return {
    slides: sample.slides,
    elapsedSeconds: 10,
    recentSlides: [1],
    index: 0,
    navigateTo(i) {
      this.index = i;
    },
    highlight() {},
  };
}
test("native audio turn chains validated tools by call ID with fresh slide context", () => {
  const turn = createTurn("item_voice");
  const ctx = context();
  const call = (name: string, args: object, call_id: string) =>
    turn.apply(ctx, [
      { type: "function_call", name, arguments: JSON.stringify(args), call_id },
    ]);
  assert.deepEqual(turn.request(ctx).input, [
    { type: "item_reference", id: "item_voice" },
  ]);
  assert.equal(turn.request(ctx).tool_choice, "required");
  call("findSlide", { query: "judgment" }, "c1");
  const request = turn.request(ctx);
  assert.match(JSON.stringify(request.input), /The human advantage/);
  assert.ok(!JSON.stringify(request.input).includes(sample.slides[3].notes));
  assert.equal((request.input[2] as { call_id: string }).call_id, "c1");
  call("goToSlide", { number: 4 }, "c2");
  assert.equal(ctx.index, 3);
  assert.match(turn.request(ctx).instructions, /Current slide 4 of 6/);
  assert.deepEqual(
    call("presentSlide", { focus: task.focus, language: task.language }, "c3")
      .delivery,
    task,
  );
});
test("live permissions reject edits, invalid targets and repeated tool calls", () => {
  const ctx = context();
  for (const [name, raw] of [
    ["nextSlide", "{bad"],
    ["goToSlide", '{"number":90}'],
    ["remove", "{}"],
    ["getSpeakerNotes", "{}"],
    ["__proto__", "{}"],
    ["presentSection", '{"language":"English","focus":"","count":10}'],
  ]) {
    assert.ok(
      Object.hasOwn(executeTool(ctx, name, raw).output as object, "error"),
    );
  }
  assert.equal(ctx.index, 0);
  const turn = createTurn("item_1");
  const call = {
    name: "nextSlide",
    arguments: "{}",
    type: "function_call" as const,
    call_id: "once",
  };
  turn.apply(ctx, [call]);
  turn.apply(ctx, [call]);
  assert.equal(ctx.index, 1);
  assert.equal(executeTool(ctx, "standby", "{}").finish, "");
  assert.deepEqual(
    executeTool(
      ctx,
      "presentSection",
      '{"language":"Taglish","focus":"","count":3}',
    ).delivery,
    { language: "Taglish", focus: "", count: 3 },
  );
});
test("spoken response uses only visible text from one slide", () => {
  const slide = sample.slides[0];
  const request = explanation(slide, task);
  assert.equal(request?.conversation, "none");
  assert.deepEqual(request?.output_modalities, ["audio"]);
  const body = JSON.stringify(request);
  assert.match(body, /Future of Work/);
  assert.ok(!body.includes(slide.notes));
  assert.ok(!body.includes("A shifting landscape"));
  assert.equal(explanation({ ...slide, elements: [] }, task), null);
});

test("server negotiates SDP without exposing credentials or enabling automatic replies", async (t) => {
  const { POST } = await import("../src/app/api/voice/route");
  const previous = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "test-only";
  t.after(() => {
    if (previous === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previous;
  });
  const offer = "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n";
  const request = () =>
    new Request("http://localhost/api/voice", {
      method: "POST",
      headers: {
        "content-type": "application/sdp",
        "content-length": String(offer.length),
      },
      body: offer,
    });
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://api.openai.com/v1/realtime/calls");
    assert.equal(
      new Headers(init.headers).get("authorization"),
      "Bearer test-only",
    );
    const form = init.body as FormData;
    assert.equal(form.get("sdp"), offer);
    const session = JSON.parse(String(form.get("session")));
    assert.deepEqual(session.tools, toolDefinitions());
    assert.ok(
      session.tools.some((t: { name: string }) => t.name === "presentSlide"),
    );
    assert.equal(session.audio.input.transcription, undefined);
    assert.equal(session.audio.input.turn_detection.create_response, false);
    assert.equal(session.audio.input.turn_detection.type, "server_vad");
    return new Response("test-sdp");
  });
  const response = await POST(request());
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "test-sdp");
});

import { liveMemory } from "../src/agent/live-memory";

test("recent presenter items and private answers inform planning only", () => {
  const memory = liveMemory(),
    ctx = context();
  const first = createTurn("earlier", memory);
  first.request(ctx);
  first.apply(ctx, [
    {
      name: "sendPrivateSuggestion",
      type: "function_call",
      arguments: '{"message":"secret code"}',
      call_id: "private",
    },
  ]);
  ctx.index = 2;
  const next = createTurn("current", memory);
  const request = next.request(ctx);
  assert.deepEqual(request.input.at(-1), {
    type: "item_reference",
    id: "current",
  });
  assert.match(JSON.stringify(request.input), /secret code/);
  assert.deepEqual(request.input, next.request(ctx).input);
  assert.doesNotMatch(
    JSON.stringify(explanation(ctx.slides[2], task, memory.covered(3))),
    /secret code|earlier/,
  );
  memory.clear();
  assert.deepEqual(memory.history(), []);
});
test("history is session scoped and bounded to four recent presenter references", () => {
  const m = liveMemory();
  for (let i = 0; i < 15; i++) createTurn("turn" + i, m).request(context());
  const refs = m.history().filter((i) => "id" in i);
  assert.deepEqual(
    refs.map((i) => i.id),
    ["turn11", "turn12", "turn13", "turn14"],
  );
  assert.deepEqual(liveMemory().history(), []);
});
test("playback completion records only public excerpts for the same slide", () => {
  const m = liveMemory(),
    ctx = context();
  m.speaking(ctx);
  m.finish();
  m.finish("late transcript");
  assert.match(JSON.stringify(m.history()), /interrupted/);
  assert.deepEqual(m.covered(1), []);
  m.speaking(ctx);
  m.finish("already explained");
  assert.deepEqual(m.covered(1), ["already explained"]);
  assert.deepEqual(m.covered(2), []);
  assert.doesNotMatch(JSON.stringify(m.history()), /late transcript/);
  m.clear();
  assert.deepEqual(m.covered(1), []);
});
