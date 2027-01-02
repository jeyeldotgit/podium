import { z } from "zod";
import { tool, empty } from "./core";
import { titleOf, type Slide } from "../../lib/deck";
export function visible(slide: Slide, index: number) {
  return {
    number: index + 1,
    title: titleOf(slide),
    elements: slide.elements.map((e) =>
      e.kind === "text"
        ? { id: e.id, kind: e.kind, text: e.text }
        : { id: e.id, kind: e.kind },
    ),
  };
}

export const lookupTools = {
  getCurrentSlide: tool(
    "Read current slide text and element IDs. No notes or image contents.",
    empty,
    ({ slides, index }) => ({ output: visible(slides[index], index) }),
  ),
  getPresentationProgress: tool(
    "Read elapsed time and recent slide numbers, oldest to newest. Use for references to a slide shown earlier, or private timing questions.",
    empty,
    (c) => ({
      output: {
        elapsedSeconds: c.elapsedSeconds,
        current: c.index + 1,
        remaining: c.slides.length - c.index - 1,
        recentSlides: c.recentSlides,
      },
    }),
  ),
  getDeckOutline: tool(
    "List slide numbers and titles to resolve a topic or relative position.",
    empty,
    ({ slides, index }) => ({
      output: {
        current: index + 1,
        slides: slides.map((s, i) => ({ number: i + 1, title: titleOf(s) })),
      },
    }),
  ),
  findSlide: tool(
    "Rank slides using visible content. Use keywords in the deck language. Compare returned snippets by meaning before navigating.",
    z.strictObject({ query: z.string().trim().min(1).max(160) }),
    ({ slides }, { query }) => {
      const terms = query
        .toLocaleLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);
      const matches = slides
        .map((s, i) => {
          const text = s.elements
            .flatMap((e) => (e.kind === "text" ? [e.text] : []))
            .join(" ");
          const lower = text.toLocaleLowerCase();
          return {
            number: i + 1,
            title: titleOf(s),
            snippet: text.slice(0, 360),
            score: terms.filter((word) => lower.includes(word)).length,
          };
        })
        .sort((a, b) => b.score - a.score);
      return { output: matches.slice(0, 6) };
    },
  ),
};
