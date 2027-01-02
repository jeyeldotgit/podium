import { useState, useRef, useEffect } from "react";
import {
  BookOpen,
  Layers,
  Mic,
  PanelRightClose,
  ArrowUp,
  Paperclip,
  Plus,
  X,
  Lightbulb,
  ListChecks,
  MessagesSquare,
  Sparkles,
  ArrowUpRight,
  FileText,
} from "lucide-react";
import Markdown from "react-markdown";
import { modes, type Mode, type Message, type Reply } from "@/agent/contracts";
import { titleOf, type Deck } from "@/lib/deck";
import { Canvas } from "./slide";
import { extract } from "@/lib/source";

const prompts = {
  Learn: [
    "Explain this slide",
    "Summarize the key points",
    "Quiz me on this topic",
  ],
  Create: [
    "Build a deck from my source",
    "Improve this slide",
    "Rewrite my speaker notes",
  ],
  Rehearse: [
    "Ask me an audience question",
    "Review my rehearsal",
    "Help me practice my opening",
  ],
};
type Props = {
  deck: Deck;
  index: number;
  close: () => void;
  apply: (deck: Deck) => void;
  practice: () => void;
  report: string;
};
export default function Assistant({
  deck,
  index,
  close,
  apply,
  practice,
  report,
}: Props) {
  const [mode, choose] = useState<Mode>("Learn");
  const [messages, log] = useState<Message[]>([]);
  const [draft, offer] = useState<{
    base: Deck;
    proposal: Deck;
    editing?: boolean;
  } | null>(null);
  const proposal = draft?.base === deck ? draft.proposal : null;
  const [input, type] = useState("");
  const [busy, wait] = useState(false);
  const [source, attach] = useState<{ name: string; text: string }>();
  const [error, warn] = useState("");
  const upload = useRef<HTMLInputElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [messages, busy, report, error]);
  function reset() {
    log([]);
    offer(null);
    warn("");
    type("");
  }
  async function send(content: string) {
    if (!content.trim() || busy) return;
    const history: Message[] = [...messages, { role: "user", content }];
    wait(true);
    warn("");
    type("");
    log(history);
    offer(null);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          deck,
          index,
          messages: history.slice(-8),
          source: source?.text,
          report: mode === "Rehearse" ? report : "",
        }),
      });
      const data: Reply & { error?: string } = await res.json();
      if (!res.ok) throw Error(data.error || "Request failed.");
      log([...history, { role: "assistant", content: data.answer }]);
      offer(
        data.proposal
          ? { base: deck, proposal: data.proposal, editing: data.editing }
          : null,
      );
    } catch (e) {
      warn((e as Error).message);
      type(content);
      log(messages);
    } finally {
      wait(false);
    }
  }
  return (
    <aside>
      <div className="panelhead">
        <Sparkles color="#365bff" />
        Podium AI
        <div className="spacer" />
        <button title="New chat" disabled={busy} onClick={reset}>
          <Plus />
        </button>
        <button title="Close assistant" onClick={close}>
          <PanelRightClose />
        </button>
      </div>
      <div className="tabs">
        {modes.map((m, i) => {
          const Icon = [BookOpen, Layers, Mic][i];
          return (
            <button
              key={m}
              disabled={busy}
              aria-pressed={mode === m}
              onClick={() => {
                reset();
                choose(m);
              }}
            >
              <Icon />
              {m}
            </button>
          );
        })}
      </div>
      <div className="feed" ref={feed}>
        {!messages.length && (
          <div className="intro">
            <svg width="46" height="46" viewBox="0 0 48 48" aria-hidden>
              {Array.from({ length: 12 }, (_, i) => (
                <ellipse
                  key={i}
                  transform={"rotate(" + i * 15 + " 24 24)"}
                  cx="24"
                  cy="24"
                  rx="10"
                  ry="22"
                  fill="none"
                  stroke="#365bff"
                  strokeWidth="1.25"
                />
              ))}
            </svg>
            <h2>
              {
                {
                  Learn: "Let’s learn together",
                  Create: "Let’s shape your story",
                  Rehearse: "Ready to practice?",
                }[mode]
              }
            </h2>
            <p>
              {
                {
                  Learn:
                    "Ask me anything about your slides or upload a source to dive deeper.",
                  Create:
                    "Describe your topic or attach a source. Review my draft before applying it.",
                  Rehearse:
                    "Time your talk, record with your microphone or practice audience questions.",
                }[mode]
              }
            </p>
            {mode === "Rehearse" && (
              <>
                <button className="primary" onClick={practice}>
                  <Mic />
                  Start rehearsal
                </button>
                {report && <p className="report">{report}</p>}
              </>
            )}
            {prompts[mode].map((prompt, i) => {
              const Icon = [Lightbulb, ListChecks, MessagesSquare][i];
              return (
                <button
                  key={prompt}
                  className="suggest"
                  disabled={busy}
                  onClick={() => send(prompt)}
                >
                  <Icon />
                  {prompt}
                  <div className="spacer" />
                  <ArrowUpRight />
                </button>
              );
            })}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role}>
            <Markdown disallowedElements={["img"]}>{m.content}</Markdown>
          </div>
        ))}
        {busy && <p>Working…</p>}
        {error && <p role="alert">{error}</p>}
        {draft && !proposal && (
          <p>Deck changed. Request a fresh draft to include your edits.</p>
        )}
        {proposal && (
          <div className="proposal">
            {proposal.slides.map((s, i) =>
              draft?.editing &&
              JSON.stringify(s) === JSON.stringify(deck.slides[i]) ? null : (
                <details key={s.id} open={draft?.editing || i === index}>
                  <summary>
                    {i + 1}. {titleOf(s)}
                  </summary>
                  <Canvas slide={s} index={i} />
                  <p>{s.notes}</p>
                </details>
              ),
            )}
            <button
              className="primary"
              onClick={() => {
                apply(proposal);
                offer(null);
              }}
            >
              {draft?.editing
                ? "Apply edits"
                : "Replace deck · " + proposal.slides.length + " slides"}
            </button>
          </div>
        )}
      </div>
      <div className="composer">
        <div className="context">
          <FileText />
          Slide {index + 1}
          {source && (
            <button onClick={() => attach(undefined)}>
              {source.name.slice(0, 19)}
              <X />
            </button>
          )}
        </div>
        <textarea
          aria-label="Message"
          placeholder="Ask Podium AI…"
          value={input}
          disabled={busy}
          maxLength={3000}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              send(input);
            }
          }}
        />
        <div className="actions">
          <input
            hidden
            ref={upload}
            type="file"
            accept=".pdf,.md,.txt"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              wait(true);
              reset();
              try {
                attach(await extract(file));
              } catch (e) {
                warn((e as Error).message);
              } finally {
                wait(false);
              }
            }}
          />
          <button
            disabled={busy}
            title="Attach PDF, TXT or Markdown"
            onClick={() => upload.current?.click()}
          >
            <Paperclip />
          </button>
          <div className="spacer" />
          <button
            className="primary send"
            title="Send"
            disabled={!input.trim() || busy}
            onClick={() => send(input)}
          >
            <ArrowUp />
          </button>
        </div>
      </div>
    </aside>
  );
}
