import { z } from "zod";
import { tool, empty } from "./core";

export const highlightTools = {
  highlightElement: tool(
    "Emphasize a visible element on the current slide using its exact ID.",
    z.strictObject({ elementId: z.string().min(1).max(64) }),
    (c, a) => {
      if (!c.slides[c.index].elements.some((e) => e.id === a.elementId))
        return { output: { error: "Unknown element" } };
      c.highlight(a.elementId);
      return { output: { ok: true } };
    },
  ),
  clearHighlights: tool("Remove audience highlighting.", empty, (c) => {
    c.highlight(null);
    return { output: { ok: true } };
  }),
};
