import { chromium } from "@playwright/test";
import { evaluate, Laminar, observe } from "@lmnr-ai/lmnr";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { deck } from "../evals/voice/dataset.ts";
import { metrics } from "../evals/voice/score.ts";
import { run } from "../evals/voice/run.mjs";
import { scenarios, grade } from "../evals/voice/memory-cases.mjs";
const enabled = !process.argv.includes("--without-memory");
const model = "gpt-realtime-2.1";
process.env.VOICE_EVAL_MODEL = process.env.OPENAI_REALTIME_MODEL = model;
const label = enabled ? "memory-on" : "memory-off";
const path = "coverage/v2-" + label + ".json";
const replay = process.argv.includes("--replay");
const report = replay
  ? JSON.parse(readFileSync(path, "utf8"))
  : { deck, created: new Date().toISOString(), rows: [] };
if (!replay) {
  mkdirSync("coverage", { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  try {
    for (const {
      id,
      start,
      prompts,
      playbacks,
      expected,
      end = start,
      ...criteria
    } of scenarios) {
      const data = {
        id,
        start,
        prompts,
        playbacks,
        elapsedSeconds: 300,
        memory: enabled,
      };
      const target = { expected, end, move: start !== end, ...criteria };
      const output = await run(browser, deck.slides, data);
      if (output.model !== model || output.failure)
        throw Error(output.failure ?? "Unexpected model");
      const scores = grade(output, target);
      report.rows.push({ taskId: id, data, target, output, scores });
      writeFileSync(path, JSON.stringify(report, null, 2));
      console.log(
        label,
        id,
        scores.pass,
        output.turns.map((t) => t.trace),
        output.finish,
      );
    }
  } finally {
    await browser.close();
  }
}
if (report.rows.length !== scenarios.length)
  throw Error("Incomplete evaluation");
if (process.env.LMNR_PROJECT_API_KEY) {
  Laminar.initialize({ projectApiKey: process.env.LMNR_PROJECT_API_KEY });
  const result = await evaluate({
    groupName: "podium-voice-memory-v2",
    name: label + "-" + Date.now(),
    metadata: {
      model,
      deck: report.deck,
      created: report.created,
      transport: "Recorded WebRTC text turns with synthetic playback fixtures",
    },
    data: report.rows.map(({ taskId, data, target }) => ({
      taskId,
      data,
      target,
    })),
    executor: async ({ id }) => {
      const output = report.rows.find((r) => r.taskId === id).output;
      for (const [i, turn] of output.turns.entries())
        await observe({ name: "recorded.turn-" + (i + 1) }, async () => turn);
      return output;
    },
    evaluators: {
      behavior: grade,
      usage: (o) => metrics(o),
      followUpMs: (o) => metrics(o.turns.at(-1)).decisionMs,
    },
  });
  if (!result || result.errorMessage)
    throw Error(result?.errorMessage ?? "Missing Laminar result");
  console.log(result.url);
} else console.warn("Local only. Set LMNR_PROJECT_API_KEY to upload.");
if (report.rows.some((r) => !r.scores.pass)) process.exitCode = 1;
