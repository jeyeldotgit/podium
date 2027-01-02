import type { Target } from "./dataset";
import type { Delivery } from "../../src/agent/tools";
export type Outcome = {
  end: number;
  moves: number[];
  highlights: (string | null)[];
  delivery?: Delivery;
  finish?: string;
  steps: {
    name: string;
    args: string;
    ms: number;
    usage: { input_tokens: number; output_tokens: number };
    error?: string;
  }[];
  model: string;
  ms: number;
  failure?: string;
};
export function score(o: Outcome, t: Target, start: number) {
  const last = o.steps.at(-1)?.name;
  const action = t.action;
  const speech = action === "presentSection" || action === "presentSlide";
  const highlight = action === "highlightElement";
  const navigation =
    o.end === t.end &&
    (start === t.end
      ? !o.moves.length
      : o.moves.length === 1 && o.moves[0] === t.end);
  const visual = highlight
    ? o.highlights.length === 1 && o.highlights[0] === "body"
    : !o.highlights.length;
  const delivery = speech
    ? o.delivery?.count === (action === "presentSection" ? 2 : 1) &&
      /taglish/i.test(o.delivery.language)
    : !o.delivery;
  const terminal =
    last === (highlight ? "standby" : action) &&
    (action !== "sendPrivateSuggestion" ||
      /\b(5|five|lima(?:ng)?)\b/i.test(o.finish ?? ""));
  const valid =
    !o.failure &&
    o.steps.every((s) => !s.error) &&
    o.finish !== "Try a shorter request.";
  return {
    pass: Number(valid && navigation && visual && delivery && terminal),
    navigation: Number(navigation),
    visual: Number(visual),
    delivery: Number(delivery),
    terminal: Number(terminal),
    valid: Number(valid),
  };
}

export function metrics(o: Outcome) {
  return {
    modelResponses: o.steps.length,
    decisionMs: o.steps.reduce((n, s) => n + s.ms, 0),
    sessionMs: o.ms,
    reportedInputTokens: o.steps.reduce((n, s) => n + s.usage.input_tokens, 0),
    reportedOutputTokens: o.steps.reduce(
      (n, s) => n + s.usage.output_tokens,
      0,
    ),
    zeroInputResponses: o.steps.filter((s) => s.usage.input_tokens === 0)
      .length,
  };
}
