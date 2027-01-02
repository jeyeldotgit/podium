import { z } from "zod";
import { agentModes } from "./contracts";

import { deckSchema, agentEditSchema, templateSchema } from "../lib/deck";
export const requestSchema = z
  .object({
    mode: z.enum(agentModes),
    deck: deckSchema,
    index: z.number().int().nonnegative(),
    source: z.string().max(60000).optional(),
    report: z.string().max(3000),
    messages: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().max(4000),
        }),
      )
      .min(1)
      .max(8),
  })
  .refine(
    (v) => v.index < v.deck.slides.length && v.messages.at(-1)?.role === "user",
  );
export type RequestData = z.infer<typeof requestSchema>;

const answer = z.string().min(1).max(4000);
export const answerSchema = z.object({ answer });
export const createSchema = answerSchema.extend({
  proposal: z
    .union([
      templateSchema,
      z.object({ edits: z.array(agentEditSchema).min(1).max(100) }),
    ])
    .nullable(),
});
