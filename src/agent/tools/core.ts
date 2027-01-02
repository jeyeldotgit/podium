import { z } from "zod";
import type { Slide } from "../../lib/deck";

export type LiveContext = {
  slides: Slide[];
  index: number;
  elapsedSeconds: number;
  recentSlides: number[];
  navigateTo: (index: number) => void;
  highlight: (elementId: string | null) => void;
};
export type Delivery = { language: string; focus: string; count: number };
export type Result = { output: unknown; finish?: string; delivery?: Delivery };
export const empty = z.strictObject({});
export const slideNumber = z.number().int().min(1).max(20);
export function tool<T extends z.ZodType>(
  description: string,
  schema: T,
  run: (context: LiveContext, args: z.infer<T>) => Result,
) {
  return {
    description,
    schema,
    execute(context: LiveContext, args: unknown) {
      const parsed = schema.safeParse(args);
      if (!parsed.success)
        return {
          output: { error: "Invalid arguments. Check the tool schema." },
        };
      return run(context, parsed.data);
    },
  };
}
