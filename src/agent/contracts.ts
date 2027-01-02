import type { Deck } from "../lib/deck";

export const modes = ["Learn", "Create", "Rehearse"] as const;
export const agentModes = [...modes, "Present"] as const;
export type AgentMode = (typeof agentModes)[number];
export type Mode = (typeof modes)[number];
export type Message = { role: "user" | "assistant"; content: string };
export type Reply = {
  answer: string;
  editing?: boolean;
  proposal?: Deck | null;
};
