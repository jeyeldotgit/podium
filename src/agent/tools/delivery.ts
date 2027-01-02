import { z } from "zod";
import { tool, slideNumber } from "./core";
const language = z.string().trim().min(1).max(40);
const focus = z.string().max(300);

export const deliveryTools = {
  presentSlide: tool(
    "Speak to the audience about the current slide and end this turn. Use the requested language or match the speaker, including Taglish. Focus is an optional topic expressed as a short phrase, use an empty string for an overview.",
    z.strictObject({ language, focus }),
    (_, a) => ({ output: { ok: true }, delivery: { ...a, count: 1 } }),
  ),
  presentSection: tool(
    "Speak across multiple slides starting on the current slide. Only for explicit delegation. Navigate to the first requested slide before calling.",
    z.strictObject({ language, focus, count: slideNumber.min(2) }),
    (c, a) =>
      c.index + a.count > c.slides.length
        ? { output: { error: "Section exceeds deck length" } }
        : { output: { ok: true }, delivery: a },
  ),
};
