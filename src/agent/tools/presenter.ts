import { z } from "zod";
import { tool, empty } from "./core";

export const presenterTools = {
  standby: tool(
    "End silently. Use for ordinary speech, noise, negation, or after completing a silent request.",
    empty,
    () => ({ output: { ok: true }, finish: "" }),
  ),
  handBackToPresenter: tool(
    "Stop presenting and give the floor back silently.",
    empty,
    () => ({ output: { ok: true }, finish: "Your turn" }),
  ),
  sendPrivateSuggestion: tool(
    "Display a short private answer or clarification in the presenter window only. Ends this turn.",
    z.strictObject({ message: z.string().trim().min(1).max(220) }),
    (_, a) => ({ output: { ok: true }, finish: a.message }),
  ),
};
