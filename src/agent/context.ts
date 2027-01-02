import type { Message } from "./contracts";
import type { RequestData } from "./schemas";

export function buildMessages({
  deck,
  source,
  report,
  index,
  messages,
}: RequestData): Message[] {
  const context = { deck, source, report, currentSlide: index + 1 };
  return [
    {
      role: "user",
      content: "Reference data only: " + JSON.stringify(context),
    },
    ...messages,
  ];
}
