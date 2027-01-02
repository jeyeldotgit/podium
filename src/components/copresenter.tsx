import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  EyeOff,
  LockKeyhole,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import type { Slide } from "@/lib/deck";

const cues = [
  [
    "Write script",
    "Write a 20-second spoken script in the language of the slide.",
  ],
  [
    "Key points",
    "Write three short spoken sentences in the language of the slide, one per line.",
  ],
  [
    "Prepare for Q&A",
    "Write one likely audience question and a concise spoken answer in the language of the slide, on separate lines.",
  ],
];
export default function CoPresenter({
  slide,
  enabled,
  toggle,
}: {
  slide: Slide;
  enabled: boolean;
  toggle: (enabled: boolean) => void;
}) {
  const [question, type] = useState("");
  const [reply, answer] = useState("");
  const [busy, wait] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  function stop() {
    request.current?.abort();
    request.current = null;
    wait(false);
  }
  async function ask(prompt: string) {
    if (!prompt.trim() || busy) return;
    const controller = new AbortController();
    request.current = controller;
    wait(true);
    answer("");
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          mode: "Present",
          deck: { name: "Live slide", slides: [slide] },
          index: 0,
          report: "",
          messages: [{ role: "user", content: prompt }],
        }),
      });
      const result = await res.json();
      if (!controller.signal.aborted) {
        answer(
          res.ok ? result.answer : result.error || "AI unavailable. Try again.",
        );
        if (res.ok) type("");
      }
    } catch {
      if (!controller.signal.aborted)
        answer("Could not reach Podium AI. Check your connection.");
    } finally {
      if (request.current === controller) stop();
    }
  }
  return (
    <div className="live-card live-ai">
      <div className="live-line">
        <Sparkles />
        <strong>Co-presenter</strong>
        <span className="private-tag">
          <LockKeyhole />
          Private
        </span>
        <div className="spacer" />
        <button
          title={enabled ? "Hide AI controls" : "Show AI controls"}
          onClick={() => {
            stop();
            toggle(!enabled);
          }}
        >
          {enabled ? <EyeOff /> : "Show"}
        </button>
      </div>
      {enabled && (
        <>
          <div className="cue-list">
            {cues.map(([label, prompt]) => (
              <button key={label} disabled={busy} onClick={() => ask(prompt)}>
                {label}
              </button>
            ))}
          </div>
          <div className="live-answer" aria-live="polite">
            {busy
              ? "Writing…"
              : reply ||
                "Get a script you can read aloud. Only you see it. Your current slide and notes go to AI when you ask."}
          </div>
          {busy ? (
            <button onClick={stop}>
              <Square />
              Stop
            </button>
          ) : (
            reply && (
              <button onClick={() => answer("")}>
                <Trash2 />
                Clear response
              </button>
            )
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void ask(question);
            }}
          >
            <input
              aria-label="Ask co-presenter privately"
              maxLength={3500}
              placeholder="Ask privately…"
              value={question}
              onChange={(e) => type(e.target.value)}
            />
            <button
              className="primary"
              title="Send private question"
              disabled={!question.trim() || busy}
            >
              <ArrowUp />
            </button>
          </form>
        </>
      )}
    </div>
  );
}
