import { z } from "zod";
import type { LiveContext, Result } from "./core";
import { presenterTools } from "./presenter";
import { lookupTools } from "./lookup";
import { navigationTools } from "./navigation";
import { highlightTools } from "./highlight";
import { deliveryTools } from "./delivery";
const liveTools = {
  ...presenterTools,
  ...lookupTools,
  ...navigationTools,
  ...highlightTools,
  ...deliveryTools,
};
export function toolDefinitions() {
  return Object.entries(liveTools).map(([name, tool]) => {
    const parameters = z.toJSONSchema(tool.schema);
    delete parameters.$schema;
    return {
      type: "function",
      name,
      description: tool.description,
      parameters,
    };
  });
}

export function executeTool(
  ctx: LiveContext,
  name: string,
  raw: string,
): Result {
  if (!Object.hasOwn(liveTools, name))
    return { output: { error: "Tool unavailable in Present mode" } };
  let args: unknown;
  try {
    args = JSON.parse(raw);
  } catch {
    return { output: { error: "Malformed arguments" } };
  }
  return liveTools[name as keyof typeof liveTools].execute(ctx, args);
}
