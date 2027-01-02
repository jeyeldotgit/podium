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
