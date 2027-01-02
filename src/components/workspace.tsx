"use client";
import { useState, useEffect, useRef, useLayoutEffect } from "react";
import {
  ImagePlus,
  Magnet,
  BringToFront,
  SendToBack,
  Type,
  Square,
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
import {
  blank,
  sample,
  applyEdits,
  restore,
  navigate,
  fonts,
  type Edit,
  type Slide,
  type Deck,
} from "@/lib/deck";
import { importImage } from "./images";
import { Canvas } from "./slide";
import Assistant from "./assistant";
import Stage from "./stage";
import Presenter from "./presenter";
import { openAudience } from "@/lib/live";

type Frame = { deck: Deck; index: number };
const initial = { deck: sample, index: 0 };
export default function Workspace() {
  const [frame, set] = useState<Frame>(initial);
  const [before, past] = useState<Frame[]>([]);
  const [after, future] = useState<Frame[]>([]);
  const [saved, save] = useState("Loading");
  const [notes, showNotes] = useState(true);
  const [stage, present] = useState<"show" | "practice" | null>(null);
  const [live, setLive] = useState<{ audience: Window | null } | null>(null);
  const [report, reportBack] = useState("");
  const [panel, toggle] = useState(true);
  const { deck, index } = frame;
  const { slides } = deck;
  const slide = slides[index];
  const [selection, select] = useState<{ slideId: string; id: string } | null>(
    null,
  );
  const selectedId = selection?.slideId === slide.id ? selection.id : undefined;
  const part =
    selectedId === "@folio"
      ? "folio"
      : selectedId === "@artwork" && slide.art !== 3
        ? "artwork"
        : null;
  const active = slide.elements.find(
    (e) => selection?.slideId === slide.id && selection.id === e.id,
  );
  const choose = (id: string) => select({ slideId: slide.id, id });
  useEffect(() => {
    queueMicrotask(() => {
      if (window.matchMedia("(max-width: 1020px)").matches) toggle(false);
      try {
        const data =
          localStorage.getItem("podium-v2") ??
          localStorage.getItem("podium-v1");
        if (data) set(restore(JSON.parse(data)));
        save("Saved in this browser");
      } catch {
        save("Storage unavailable");
      }
    });
  }, []);
  useEffect(() => {
    if (saved === "Loading" || saved === "Storage unavailable") return;
    try {
      localStorage.setItem("podium-v2", JSON.stringify(frame));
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
  const [snap, setSnap] = useState(true);
  const picker = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const current = useRef(frame);
  useLayoutEffect(() => {
    current.current = frame;
  }, [frame]);
  async function upload(file: File) {
    setUploading(true);
    setUploadError("");
    try {
      const element = await importImage(file);
      if (frame !== current.current)
        throw Error(
          "Slide changed during upload. Please choose the image again.",
        );
      edit({ type: "upload", slideId: slide.id, element });
      choose(element.id);
    } catch (error) {
      setUploadError(
        error instanceof Error ? error.message : "Image upload failed.",
      );
    } finally {
      setUploading(false);
    }
  }
  function edit(...commands: Edit[]) {
    commit(applyEdits(deck, commands));
  }
  function add(kind: "text" | "shape") {
    const id = crypto.randomUUID();
    const box = { x: 60, y: 35 + (slide.elements.length % 6) * 6, width: 30 };
    edit({
      type: "add",
      slideId: slide.id,
      element:
        kind === "text"
          ? {
              id,
              kind,
              box,
              role: "text",
              text: "New text",
              font: "Manrope",
              color: "#111936",
              size: 3,
            }
          : { id, kind, box, height: 12, color: "#3159fb" },
    });
    choose(id);
  }
  function insert(item: Slide) {
    const next = [...slides];
    next.splice(index + 1, 0, item);
    commit({ ...deck, slides: next }, index + 1);
  }
  function go(index: number) {
    set({
      ...frame,
      index: navigate(slides, frame.index, {
        type: "go",
        slideId: slides[index].id,
      }),
    });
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
          onClick={() => setLive({ audience: openAudience() })}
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
                key={s.id}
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
              onClick={() =>
                edit({
                  type: "art",
                  slideId: slide.id,
                  art: (slide.art + 1) % 4,
                })
              }
            >
              <Palette />
              <span>Design</span>
            </button>
            <button
              title="Duplicate slide"
              disabled={slides.length >= 20}
              onClick={() => insert({ ...slide, id: crypto.randomUUID() })}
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
          <div className="formatbar" role="toolbar" aria-label="Element tools">
            <button
              disabled={slide.elements.length >= 32}
              onClick={() => add("text")}
              title="Add text"
            >
              <Type />
              Text
            </button>
            <button
              disabled={slide.elements.length >= 32}
              onClick={() => add("shape")}
              title="Add rectangle"
            >
              <Square />
              Shape
            </button>
            <input
              ref={picker}
              type="file"
              aria-label="Upload image"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (file) void upload(file);
              }}
            />
            <button
              disabled={uploading || slide.elements.length >= 32}
              title="Add image"
              onClick={() => picker.current?.click()}
            >
              <ImagePlus />
              {uploading ? "Saving…" : "Image"}
            </button>
            <button
              title="Snap to guides (hold Alt to bypass)"
              aria-pressed={snap}
              onClick={() => setSnap(!snap)}
            >
              <Magnet />
            </button>
            {active ? (
              <>
                <i />
                {active.kind === "text" && (
                  <>
                    <select
                      aria-label="Font family"
                      value={active.font}
                      onChange={(e) =>
                        edit({
                          type: "font",
                          slideId: slide.id,
                          elementId: active.id,
                          font: e.target.value as keyof typeof fonts,
                        })
                      }
                    >
                      {Object.keys(fonts).map((f) => (
                        <option key={f}>{f}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Font size in percent of slide width"
                      value={active.size ?? ""}
                      onChange={(e) =>
                        edit({
                          type: "size",
                          slideId: slide.id,
                          elementId: active.id,
                          size: Number(e.target.value) || null,
                        })
                      }
                    >
                      <option value="">Auto</option>
                      {Array.from(
                        new Set(
                          [
                            1.5,
                            2,
                            2.5,
                            3,
                            4,
                            5,
                            6,
                            7,
                            8,
                            9,
                            10,
                            active.size,
                          ].filter((n) => n !== null),
                        ),
                      ).map((n) => (
                        <option key={n} value={n}>
                          {n}%
                        </option>
                      ))}
                    </select>
                  </>
                )}
                {active.kind === "image" ? (
                  <select
                    aria-label="Image fit"
                    value={active.fit}
                    onChange={(e) =>
                      edit({
                        type: "fit",
                        slideId: slide.id,
                        elementId: active.id,
                        fit: e.target.value === "cover" ? "cover" : "contain",
                      })
                    }
                  >
                    <option value="contain">Fit image</option>
                    <option value="cover">Fill frame</option>
                  </select>
                ) : (
                  <input
                    aria-label="Element color"
                    type="color"
                    value={active.color}
                    onChange={(e) =>
                      edit({
                        type: "color",
                        slideId: slide.id,
                        elementId: active.id,
                        color: e.target.value,
                      })
                    }
                  />
                )}
                <button
                  title="Bring to front"
                  onClick={() =>
                    edit({
                      type: "layer",
                      front: true,
                      slideId: slide.id,
                      elementId: active.id,
                    })
                  }
                >
                  <BringToFront />
                </button>
                <button
                  title="Send to back"
                  onClick={() =>
                    edit({
                      type: "layer",
                      front: false,
                      slideId: slide.id,
                      elementId: active.id,
                    })
                  }
                >
                  <SendToBack />
                </button>
                <button
                  title="Delete element"
                  onClick={() =>
                    edit({
                      type: "remove",
                      slideId: slide.id,
                      elementId: active.id,
                    })
                  }
                >
                  <Trash2 />
                </button>
              </>
            ) : part ? (
              <>
                <i />
                <small>
                  {part === "artwork" ? "Slide artwork" : "Slide number"}
                </small>
                <button
                  onClick={() =>
                    edit({
                      type: "templatePart",
                      slideId: slide.id,
                      part,
                      frame: null,
                    })
                  }
                >
                  Reset position & size
                </button>
              </>
            ) : (
              <small>Select an element to format</small>
            )}
          </div>
          {uploadError && (
            <button role="alert" onClick={() => setUploadError("")}>
              {uploadError} ×
            </button>
          )}
          <div
            className="desk"
            onPointerDown={(e) => {
              if (!(e.target as HTMLElement).closest("[data-element]"))
                select(null);
            }}
          >
            <div className="paper">
              <Canvas
                slide={slide}
                index={index}
                key={slide.id}
                snap={snap}
                edit={edit}
                select={choose}
                active={selectedId}
              />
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
                onChange={(e) =>
                  edit({
                    type: "notes",
                    slideId: slide.id,
                    notes: e.target.value,
                  })
                }
              />
            )}
          </div>
        </section>
        <Assistant
          {...frame}
          close={() => toggle(false)}
          apply={(next) =>
            commit(
              next,
              Math.max(
                0,
                next.slides.findIndex((s) => s.id === slide.id),
              ),
            )
          }
          practice={() => {
            reportBack("");
            present("practice");
          }}
          report={report}
        />
      </main>
      {live && (
        <Presenter
          deck={deck}
          start={index}
          initialWindow={live.audience}
          close={(i) => {
            setLive(null);
            go(i);
          }}
        />
      )}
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
          <Canvas key={s.id} index={i} slide={s} />
        ))}
      </div>
    </>
  );
}
