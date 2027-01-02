import { test } from "node:test";
import assert from "node:assert/strict";
import { cases, deck } from "../evals/voice/dataset";
import { metrics, score, type Outcome } from "../evals/voice/score";
import { deckSchema } from "../src/lib/deck";

const output: Outcome = {
  model: "test",
  ms: 900,
  end: 2,
  highlights: [],
  moves: [],
  steps: [
    {
      name: "standby",
      args: "{}",
      ms: 300,
      usage: { input_tokens: 0, output_tokens: 24 },
    },
  ],
  finish: "",
};
test("voice fixtures have unique ids and valid slides", () => {
  deckSchema.parse(deck);
  assert.equal(new Set(cases.map((c) => c.taskId)).size, cases.length);
  for (const { data, target } of cases) {
    assert.ok(deck.slides[data.start - 1]);
    assert.ok(deck.slides[target.end - 1]);
  }
});
test("a silent turn fails on a temporary slide change, delivery or invalid call", () => {
  const check = (o: Partial<Outcome>) =>
    score({ ...output, ...o }, { action: "standby", end: 2 }, 2).pass;
  assert.equal(check({}), 1);
  assert.equal(check({ moves: [3, 2] }), 0);
  assert.equal(
    check({ delivery: { language: "Taglish", focus: "", count: 1 } }),
    0,
  );
  assert.equal(check({ steps: [{ ...output.steps[0], error: "invalid" }] }), 0);
  assert.equal(metrics(output).decisionMs, 300);
  assert.equal(metrics(output).zeroInputResponses, 1);
});
