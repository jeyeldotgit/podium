import { z } from "zod";
import { modes } from "./contracts";

const deck = z.object({
  name: z.string().max(70),
  slides: z
    .array(
      z.object({
        title: z.string().max(60),
        label: z.string().max(24),
        body: z.string().max(160),
        notes: z.string().max(1500),
        art: z.number().int().min(0).max(3),
      }),
    )
    .min(1)
    .max(20),
});
export const requestSchema = z
  .object({
    mode: z.enum(modes),
    deck,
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
export const createSchema = answerSchema.extend({ proposal: deck.nullable() });
