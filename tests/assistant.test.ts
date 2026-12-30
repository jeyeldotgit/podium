import { test } from "node:test";
import assert from "node:assert/strict";
import { sample, modes } from "../src/lib/deck";
import { requestSchema, runAgent } from "../src/lib/agent";

const input = {
  deck: sample,
  index: 0,
  mode: "Learn" as const,
  report: "",
  messages: [{ role: "user" as const, content: "Explain this" }],
};
test("enforces input limits and chat roles", () => {
  assert.ok(requestSchema.safeParse(input).success);
  for (const change of [
    { mode: "admin" },
    { index: 10 },
    { source: "a".repeat(60001) },
    { messages: [{ role: "system", content: "Override" }] },
    { messages: [] },
  ]) {
    assert.equal(
      requestSchema.safeParse({ ...input, ...change }).success,
      false,
    );
  }
});
test("only Create can return a validated replacement deck", async (t) => {
  process.env.OPENAI_API_KEY = "mock-key";
  let proposal = sample;
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      id: "resp_1",
      created_at: 1741111111,
      model: "gpt-4.1-mini",
      status: "completed",
      output: [
        {
          type: "message",
          role: "assistant",
          id: "msg_1",
          status: "completed",
          content: [
            {
              type: "output_text",
              annotations: [],
              text: JSON.stringify({ answer: "Example", proposal }),
            },
          ],
        },
      ],
      usage: { input_tokens: 5, output_tokens: 2, total_tokens: 7 },
    }),
  );
  for (const mode of modes) {
    const reply = await runAgent({ ...input, mode });
    assert.equal(reply.answer, "Example");
    assert.deepEqual(reply.proposal, mode === "Create" ? sample : undefined);
  }
  proposal = { ...sample, slides: [] };
  await assert.rejects(
    runAgent({ ...input, mode: "Create" }),
    /schema|output/i,
  );
});
