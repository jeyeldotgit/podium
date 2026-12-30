"use client";
import { useState, useEffect } from "react";
import {
  FilePlus2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Play,
  Plus,
  Undo2,
  Redo2,
  Trash2,
  PanelRightOpen,
  NotepadText,
  ChevronDown,
  Palette,
  Maximize2,
  CloudCheck,
} from "lucide-react";
import { blank, sample, type Slide, type Deck } from "@/lib/deck";
import { Canvas } from "./slide";
import Assistant from "./assistant";
import Stage from "./stage";

type Frame = { deck: Deck; index: number };
const initial = { deck: sample, index: 0 };
export default function Workspace() {
  const [frame, set] = useState<Frame>(initial);
  const [before, past] = useState<Frame[]>([]);
  const [after, future] = useState<Frame[]>([]);
  const [saved, save] = useState("Loading");
  const [notes, showNotes] = useState(true);
  const [stage, present] = useState<"show" | "practice" | null>(null);
  const [report, reportBack] = useState("");
  const [panel, toggle] = useState(true);
  const { deck, index } = frame;
  const { slides } = deck;
  const slide = slides[index];
  useEffect(() => {
    queueMicrotask(() => {
      if (window.matchMedia("(max-width: 1020px)").matches) toggle(false);
      try {
        const data = localStorage.getItem("podium-v1");
        if (data) set(JSON.parse(data));
        save("Saved in this browser");
      } catch {
        save("Storage unavailable");
      }
    });
  }, []);
  useEffect(() => {
    if (saved === "Loading") return;
    try {
      localStorage.setItem("podium-v1", JSON.stringify(frame));
    } catch {
      queueMicrotask(() => save("Storage unavailable"));
    }
  }, [frame, saved]);
  useEffect(() => {
    document
      .querySelector(".selected")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [index]);
  function commit(deck: Deck, index = frame.index) {
    past([...before.slice(-79), frame]);
    future([]);
    set({ deck, index });
  }
  function edit(change: Partial<Slide>) {
    commit({
      ...deck,
      slides: slides.map((s, i) => (i === index ? { ...s, ...change } : s)),
    });
  }
  function insert(item: Slide) {
    const next = [...slides];
    next.splice(index + 1, 0, item);
    commit({ ...deck, slides: next }, index + 1);
  }
  function go(index: number) {
    set({ ...frame, index });
  }
  function undo() {
    if (before.length) {
      future([frame, ...after]);
      set(before.at(-1)!);
      past(before.slice(0, -1));
    }
  }
  function redo() {
    if (after.length) {
      past([...before, frame]);
      set(after[0]);
      future(after.slice(1));
    }
  }
  return (
    <>
      <header>
        <strong className="brand">
          <svg viewBox="0 0 32 32" width="30">
            <path
              fill="#3159ff"
              d="M2 9L19 1v7L2 16zm0 10L30 6v8L2 27zm9 7 14-7v7l-14 6z"
            />
          </svg>
          Podium
        </strong>
        <i />
        <input
          aria-label="Presentation name"
          value={deck.name}
          maxLength={70}
          onChange={(e) => commit({ ...deck, name: e.target.value })}
        />
        <span className="saved" title={saved}>
          {saved.startsWith("Saved") ? <CloudCheck size={18} /> : saved}
        </span>
        <div className="spacer" />
        <button
          title="New deck"
          onClick={() => {
            if (
              confirm(
                "Start a blank deck? This replaces the current deck in this browser. You can undo until reload.",
              )
            )
              commit({ name: "Untitled presentation", slides: [blank()] }, 0);
          }}
        >
          <FilePlus2 />
        </button>
        <button
          className="outline"
          title="Print or save as PDF"
          onClick={() => window.print()}
        >
          <Download />
          <span>Export</span>
        </button>
        <button
          className="primary"
          title="Present"
          onClick={() => present("show")}
        >
          <Play fill="currentColor" />
          <span>Present</span>
        </button>
        <button
          className={panel ? "mobile" : "icon"}
          title="Open assistant"
          onClick={() => toggle(true)}
        >
          <PanelRightOpen />
        </button>
      </header>
      <main className={panel ? "opened" : ""}>
        <nav>
          <div className="navtitle">
            Slides <small>{slides.length}</small>
            <div className="spacer" />
            <button
              title="Add slide"
              disabled={slides.length >= 20}
              onClick={() => insert(blank())}
            >
              <Plus />
            </button>
          </div>
          <div className="rail">
            {slides.map((s, i) => (
              <button
                key={i}
                className={"thumb " + (index === i ? "selected" : "")}
                onClick={() => go(i)}
              >
                <small>{i + 1}</small>
                <Canvas slide={s} index={i} />
              </button>
            ))}
            <button
              className="add"
              disabled={slides.length >= 20}
              onClick={() => insert(blank())}
            >
              <Plus />
              Add slide
            </button>
          </div>
        </nav>
        <section className="editor">
          <div className="toolbar">
            <button title="Undo" disabled={!before.length} onClick={undo}>
              <Undo2 />
            </button>
            <button title="Redo" disabled={!after.length} onClick={redo}>
              <Redo2 />
            </button>
            <i />
            <button
              title="Change artwork"
              onClick={() => edit({ art: (slide.art + 1) % 4 })}
            >
              <Palette />
              <span>Design</span>
            </button>
            <button
              title="Duplicate slide"
              disabled={slides.length >= 20}
              onClick={() => insert({ ...slide })}
            >
              <Copy />
            </button>
            <button
              title="Delete slide"
              disabled={slides.length === 1}
              onClick={() =>
                commit(
                  { ...deck, slides: slides.filter((_, i) => i !== index) },
                  Math.min(index, slides.length - 2),
                )
              }
            >
              <Trash2 />
            </button>
            <div className="spacer" />
            <button
              title="Previous"
              disabled={!index}
              onClick={() => go(index - 1)}
            >
              <ChevronLeft />
            </button>
            <small>
              {index + 1} / {slides.length}
            </small>
            <button
              title="Next"
              disabled={index === slides.length - 1}
              onClick={() => go(index + 1)}
            >
              <ChevronRight />
            </button>
            <i />
            <button title="Preview slide" onClick={() => present("show")}>
              <Maximize2 />
            </button>
          </div>
          <div className="desk">
            <div className="paper">
              <Canvas slide={slide} index={index} edit={edit} />
            </div>
          </div>
          <div className="notes">
            <button onClick={() => showNotes(!notes)}>
              <NotepadText />
              Speaker notes
              <div className="spacer" />
              {!notes ? <Plus /> : <ChevronDown />}
            </button>
            {notes && (
              <textarea
                aria-label="Speaker notes"
                maxLength={1500}
                value={slide.notes}
                placeholder="Add speaker notes…"
                onChange={(e) => edit({ notes: e.target.value })}
              />
            )}
          </div>
        </section>
        <Assistant
          {...frame}
          close={() => toggle(false)}
          apply={(deck) => commit(deck, 0)}
          practice={() => {
            reportBack("");
            present("practice");
          }}
          report={report}
        />
      </main>
      {stage && (
        <Stage
          slides={slides}
          start={stage === "practice" ? 0 : index}
          practice={stage === "practice"}
          close={(r) => {
            present(null);
            if (r) reportBack(r);
          }}
        />
      )}
      <div className="print">
        {slides.map((s, i) => (
          <Canvas key={i} index={i} slide={s} />
        ))}
      </div>
    </>
  );
}
