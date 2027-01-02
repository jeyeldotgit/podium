import { evaluate, Laminar, observe } from "@lmnr-ai/lmnr";
import type { Input, Target } from "./dataset";
import { metrics, score, type Outcome } from "./score";
import type { Deck } from "../../src/lib/deck";
export async function publish(
  report: {
    created: string;
    deck: Deck;
    rows: { taskId: string; data: Input; target: Target; output: Outcome }[];
  },
  replay: boolean,
) {
  Laminar.initialize({ projectApiKey: process.env.LMNR_PROJECT_API_KEY });
  const result = await evaluate({
    groupName: "podium-voice",
    name: report.rows[0].output.model + "-" + Date.now(),
    metadata: {
      created: report.created,
      model: report.rows[0].output.model,
      deck: report.deck,
      replay,
      transport: "WebRTC text input, recorded decisions",
    },
    data: report.rows.map(({ taskId, data, target }) => ({
      taskId,
      data,
      target,
    })),
    executor: async (input: Input) => {
      const output = report.rows.find((r) => r.taskId === input.id)!.output;
      for (const step of output.steps)
        await observe({ name: "recorded." + step.name }, async () => step);
      return output;
    },
    evaluators: {
      usage: (output: Outcome) => metrics(output),
      behavior: (output: Outcome, target?: Target, data?: Input) =>
        score(output, target!, data!.start),
    },
  });
  if (!result || result.errorMessage)
    throw Error(result?.errorMessage ?? "Missing Laminar evaluation");
  console.log(result.url);
}
