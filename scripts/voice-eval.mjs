// Opt-in paid evaluation. A replay never connects to OpenAI.
import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { cases, deck } from "../evals/voice/dataset.ts";
import { metrics, score } from "../evals/voice/score.ts";
import { run } from "../evals/voice/run.mjs";
import { publish } from "../evals/voice/laminar.ts";
const replay = process.argv.includes("--replay");
const model = process.env.VOICE_EVAL_MODEL;
if (model && !["gpt-realtime-2.1", "gpt-realtime-2.1-mini"].includes(model))
  throw Error("Unsupported evaluation model");
const file =
  process.env.VOICE_REPORT ||
  (model ? `coverage/${model}.json` : "coverage/voice.json");
const report = replay
  ? JSON.parse(readFileSync(file, "utf8"))
  : { created: new Date().toISOString(), deck, rows: [] };
if (!replay) {
  if (model) process.env.OPENAI_REALTIME_MODEL = model;
  mkdirSync("coverage", { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  try {
    for (const item of cases) {
      const output = await run(browser, deck.slides, item.data);
      if (model && output.model !== model)
        throw Error(
          output.failure || "Unexpected session model: " + output.model,
        );
      const scores = score(output, item.target, item.data.start);
      report.rows.push({ ...item, output, scores });
      writeFileSync(file, JSON.stringify(report, null, 2));
      console.log(
        item.taskId,
        scores.pass,
        output.steps.map((s) => s.name).join(" → "),
        output.ms,
        output.failure ?? "",
      );
      if (output.failure && !output.steps.length) throw Error(output.failure);
    }
  } finally {
    await browser.close();
  }
}
console.table(
  report.rows.map(({ taskId, output }) => ({ taskId, ...metrics(output) })),
);
const passed = report.rows.filter((r) => r.scores.pass).length;
console.log(passed + "/" + report.rows.length, file);
if (process.env.LMNR_PROJECT_API_KEY) await publish(report, replay);
else {
  console.warn(
    "No Laminar key. Saved locally. Set LMNR_PROJECT_API_KEY and run npm run eval:voice -- --replay.",
  );
  if (replay) process.exitCode = 1;
}
if (passed !== report.rows.length) process.exitCode = 1;
