import { generateText, Output } from "ai";
import { openai } from "@ai-sdk/openai";
import type { Reply } from "./contracts";
import { buildMessages } from "./context";
import { systemPrompt } from "./instructions";
import { answerSchema, createSchema, type RequestData } from "./schemas";

export async function runAgent(
  data: RequestData,
  abortSignal?: AbortSignal,
): Promise<Reply> {
  const config = {
    model: openai(process.env.OPENAI_MODEL || "gpt-4.1-mini"),
    system: systemPrompt(data.mode),
    messages: buildMessages(data),
    abortSignal,
    maxRetries: 1,
    timeout: 60000,
    providerOptions: { openai: { store: false } },
  };
  if (data.mode === "Create") {
    const result = await generateText({
      ...config,
      maxOutputTokens: 8000,
      output: Output.object({
        schema: createSchema,
      }),
    });
    return result.output;
  }
  const result = await generateText({
    ...config,
    maxOutputTokens: 1200,
    output: Output.object({ schema: answerSchema }),
  });
  return { answer: result.output.answer };
}
