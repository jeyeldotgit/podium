import { useState, useEffect, useRef, useCallback } from "react";
import {
  ChevronLeft,
  ChevronRight,
  MonitorUp,
  MonitorOff,
  Monitor,
  Clock3,
  NotebookPen,
  Presentation,
  X,
} from "lucide-react";
import { navigate, titleOf, type Deck } from "@/lib/deck";
import { audienceFrame, openAudience } from "@/lib/live";
import { Canvas } from "./slide";
import VoiceControls from "./voice-controls";
import CoPresenter from "./copresenter";

type Props = {
  deck: Deck;
  start: number;
  initialWindow: Window | null;
  close: (index: number) => void;
};
export default function Presenter({
  deck,
  start,
  initialWindow,
  close,
}: Props) {
  const { slides } = deck;
  const [index, setIndex] = useState(start);
  const [highlight, setHighlight] = useState<string | null>(null);
  const go = useCallback((i: number) => {
    setHighlight(null);
    setIndex(i);
  }, []);
  const [audience, setAudience] = useState(initialWindow);
  const [connected, connect] = useState(false);
  const [enabled, toggle] = useState(true);
  const [blank, blackout] = useState(false);
  const [seconds, tick] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const slide = slides[index],
    next = slides[index + 1];
  const step = useCallback(
    (type: "next" | "previous") => {
      setHighlight(null);
      setIndex((i) => navigate(slides, i, { type }));
    },
    [slides],
  );
  const send = useCallback(() => {
    if (audience && !audience.closed)
      audience.postMessage(
        audienceFrame(slide, index, blank, highlight),
        location.origin,
      );
  }, [audience, slide, index, blank, highlight]);
  function end() {
    audience?.close();
    close(index);
  }
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.focus();
    const startTime = Date.now();
    const timer = setInterval(
      () => tick(Math.floor((Date.now() - startTime) / 1000)),
      1000,
    );
    return () => {
      el.close();
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    function message(e: MessageEvent) {
      if (!audience || e.source !== audience || e.origin !== location.origin)
        return;
      switch (e.data) {
        case "podium:request":
          send();
          break;
        case "podium:ready":
          connect(true);
          break;
        case "podium:offline":
          connect(false);
          break;
        case "podium:blackout":
          blackout((value) => !value);
          break;
        case "podium:next":
          step("next");
          break;
        case "podium:previous":
          step("previous");
          break;
      }
    }
    function key(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      if (e.key === " " && e.target instanceof HTMLButtonElement) return;
      if (["ArrowRight", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        step("next");
      }
      if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        step("previous");
      }
      if (e.key.toLowerCase() === "b" && !e.repeat) blackout((value) => !value);
    }
    const cleanup = () => audience?.close();
    window.addEventListener("message", message);
    window.addEventListener("keydown", key);
    window.addEventListener("pagehide", cleanup);
    const poll = setInterval(() => {
      if (audience?.closed) {
        setAudience(null);
        connect(false);
      } else if (!connected) send();
    }, 750);
    send();
    return () => {
      window.removeEventListener("message", message);
      window.removeEventListener("keydown", key);
      window.removeEventListener("pagehide", cleanup);
      clearInterval(poll);
    };
  }, [audience, connected, send, step]);
  return (
    <dialog
      ref={dialog}
      aria-label="Presenter view"
      className="stage presenter"
      onCancel={(e) => {
        e.preventDefault();
        end();
      }}
    >
      <div className="live-top live-line">
        <Presentation />
        <strong>Presenter view</strong>
        <span
          className={"live-status" + (connected && !blank ? " online" : "")}
        >
          {!audience
            ? "Disconnected"
            : !connected
              ? "Connecting…"
              : blank
                ? "Screen blank"
                : "Live"}
        </span>
        <div className="spacer" />
        <span className="live-line timer">
          <Clock3 />
          {String(Math.floor(seconds / 60)).padStart(2, "0")}:
          {String(seconds % 60).padStart(2, "0")}
        </span>
        <button
          onClick={() => {
            if (audience && !audience.closed) audience.focus();
            else {
              connect(false);
              setAudience(openAudience());
            }
          }}
        >
          <MonitorUp />
          {audience ? "Show audience" : "Open audience"}
        </button>
        <button className="end-show" onClick={end} title="Exit">
          <X />
          End
        </button>
      </div>
      {blank ? (
        <div className="voice-bar">
          Voice off while the audience screen is blank.
        </div>
      ) : (
        <VoiceControls
          slides={slides}
          index={index}
          seconds={seconds}
          go={go}
          highlight={setHighlight}
          audience={connected ? audience : null}
        />
      )}
      <div className="live-layout">
        <div className="live-primary">
          <div className="live-current">
            <div>
              <Canvas slide={slide} index={index} highlight={highlight} />
            </div>
          </div>
          <div className="live-controls live-line">
            <button
              title="Previous slide"
              disabled={!index}
              onClick={() => step("previous")}
            >
              <ChevronLeft />
            </button>
            <select
              aria-label="Jump to slide"
              value={slide.id}
              onChange={(e) =>
                go(
                  navigate(slides, index, {
                    type: "go",
                    slideId: e.target.value,
                  }),
                )
              }
            >
              {slides.map((s, i) => (
                <option key={s.id} value={s.id}>
                  {i + 1} / {slides.length} · {titleOf(s)}
                </option>
              ))}
            </select>
            <button
              title="Next slide"
              className="primary"
              disabled={!next}
              onClick={() => step("next")}
            >
              <ChevronRight />
            </button>
            <div className="spacer" />
            {highlight && (
              <button onClick={() => setHighlight(null)}>
                Clear highlight
              </button>
            )}
            <button
              title="Toggle audience blackout (B)"
              aria-pressed={blank}
              onClick={() => blackout(!blank)}
            >
              {blank ? <Monitor /> : <MonitorOff />}
              {blank ? "Resume" : "Blank screen"}
            </button>
          </div>
          <div className="live-card live-notes">
            <div className="live-line">
              <NotebookPen />
              <strong>Speaker notes</strong>
            </div>
            <p>{slide.notes || "No notes for this slide."}</p>
          </div>
        </div>
        <div className="live-side">
          <div className="live-card live-next">
            <div className="live-line">
              <strong>Up next</strong>
              <div className="spacer" />
              {next ? "Slide " + (index + 2) : "End of deck"}
            </div>
            {next && <Canvas slide={next} index={index + 1} />}
          </div>
          <CoPresenter
            key={slide.id}
            slide={slide}
            enabled={enabled}
            toggle={toggle}
          />
        </div>
      </div>
      <div className="live-hint">
        {!audience
          ? "Allow pop-ups and click Open audience to reconnect."
          : "Share only the Audience window. Double-click it for full screen."}{" "}
        <span>← → Navigate　 B Blackout　 Esc End</span>
      </div>
    </dialog>
  );
}
