import { titleOf } from "../lib/deck";
import type { LiveContext } from "./tools/core";

type Entry = {
  itemId?: string;
  slide: number;
  title: string;
  actions: string[];
  privateReply?: string;
  playback?: "interrupted" | "completed";
  spoken?: string;
};

// One instance per connection. Only reference native input items in the same session.
export function liveMemory() {
  let entries: Entry[] = [];
  let pending: Entry | undefined;
  const add = (ctx: LiveContext, itemId?: string) => {
    const entry: Entry = {
      itemId,
      slide: ctx.index + 1,
      title: titleOf(ctx.slides[ctx.index]).slice(0, 100),
      actions: [],
    };
    entries = [...entries.slice(-7), entry];
    return entry;
  };
  return {
    history() {
      const items: object[] = [];
      const recent = entries.filter((e) => e.itemId).slice(-4);
      for (const entry of entries) {
        const { itemId, ...record } = entry;
        if (itemId && recent.includes(entry))
          items.push({ type: "item_reference", id: itemId });
        else if (
          !record.playback &&
          !record.privateReply &&
          !record.actions.some((a) => !a.startsWith("standby@"))
        )
          continue;
        items.push({
          type: "message",
          role: "user",
          content: [
            { type: "input_text", text: JSON.stringify({ pastTurn: record }) },
          ],
        });
      }
      return items;
    },
    begin(ctx: LiveContext, itemId: string) {
      return add(ctx, itemId);
    },
    speaking(ctx: LiveContext) {
      pending = add(ctx);
    },
    finish(transcript?: string) {
      if (!pending) return;
      pending.playback = transcript === undefined ? "interrupted" : "completed";
      if (transcript) pending.spoken = transcript.slice(0, 800);
      pending = undefined;
    },
    covered(slide: number) {
      return entries
        .filter((e) => e.slide === slide && e.spoken)
        .slice(-2)
        .map((e) => e.spoken!);
    },
    clear() {
      entries = [];
      pending = undefined;
    },
  };
}
export type LiveMemory = ReturnType<typeof liveMemory>;
