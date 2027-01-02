import type { Deck } from "../lib/deck";

export const modes = ["Learn", "Create", "Rehearse"] as const;
export type Mode = (typeof modes)[number];
export type Message = { role: "user" | "assistant"; content: string };
export type Reply = { answer: string; proposal?: Deck | null };
