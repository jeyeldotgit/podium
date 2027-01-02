import { z } from "zod";
import { navigate, type Navigation } from "../../lib/deck";
import {
  tool,
  empty,
  slideNumber,
  type LiveContext,
  type Result,
} from "./core";
import { visible } from "./lookup";
function move(ctx: LiveContext, command: Navigation): Result {
  const index = navigate(ctx.slides, ctx.index, command);
  if (index === ctx.index && command.type !== "go")
    return {
      output: { error: "Deck boundary" },
      finish: "No more slides in that direction.",
    };
  ctx.navigateTo(index);
  return { output: visible(ctx.slides[index], index) };
}

export const navigationTools = {
  nextSlide: tool("Advance by one slide. Returns the new slide.", empty, (c) =>
    move(c, { type: "next" }),
  ),
  previousSlide: tool("Move back one slide.", empty, (c) =>
    move(c, { type: "previous" }),
  ),
  goToSlide: tool(
    "Jump to an existing 1-based slide number.",
    z.strictObject({ number: slideNumber }),
    (c, a) => {
      const slide = c.slides[a.number - 1];
      return slide
        ? move(c, { type: "go", slideId: slide.id })
        : { output: { error: "No such slide" } };
    },
  ),
};
