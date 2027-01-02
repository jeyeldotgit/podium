import { useState, useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, Mic, Square, X } from "lucide-react";
import { navigate, type Slide } from "@/lib/deck";
import { Canvas } from "./slide";

export default function Stage({
  slides,
  start,
  practice,
  close,
}: {
  slides: Slide[];
  start: number;
  practice: boolean;
  close: (result?: string) => void;
}) {
  const [index, go] = useState(start);
  const [seconds, tick] = useState(0);
  const [status, update] = useState("");
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const mounted = useRef(false);
  const [busy, wait] = useState(false);
  useEffect(() => {
    mounted.current = true;
    const timer = setInterval(() => tick((t) => t + 1), 1000);
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") close();
      if (["ArrowRight", " "].includes(e.key)) {
        e.preventDefault();
        go((i) => navigate(slides, i, { type: "next" }));
      }
      if (e.key === "ArrowLeft")
        go((i) => navigate(slides, i, { type: "previous" }));
    }
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", key);
      mounted.current = false;
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, [slides, close]);
  async function record() {
    try {
      if (!window.MediaRecorder) throw Error();
      wait(true);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      let mic: MediaRecorder;
      try {
        mic = new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
        mic.start();
      } catch (error) {
        stream.getTracks().forEach((t) => t.stop());
        throw error;
      }
      recorder.current = mic;
      setRecording(true);
      tick(0);
      update("Recording · Finish sends audio to OpenAI");
    } catch {
      update("Microphone unavailable. Timer is running.");
    } finally {
      wait(false);
    }
  }
  async function finish() {
    const summary =
      "Rehearsal · " +
      seconds +
      "s · reached slide " +
      (index + 1) +
      " of " +
      slides.length;
    const mic = recorder.current;
    if (!mic || mic.state === "inactive") return close(summary);
    wait(true);
    const blob = await new Promise<Blob>((resolve) => {
      mic.ondataavailable = (e) => resolve(e.data);
      mic.stop();
    });
    mic.stream.getTracks().forEach((t) => t.stop());
    try {
      const res = await fetch("/api/transcribe", {
        method: "POST",
        body: blob,
      });
      if (!res.ok) throw Error();
      const { text } = await res.json();
      const words = text.trim().split(/\s+/).length;
      const fillers = text.match(/\b(um+|uh+|erm+)\b/gi)?.length || 0;
      if (mounted.current)
        close(
          summary +
            " · " +
            Math.round((words * 60) / Math.max(1, seconds)) +
            " words/min · " +
            fillers +
            " transcribed fillers\n" +
            text.slice(0, 2600),
        );
    } catch {
      if (mounted.current)
        close(
          summary +
            " · Transcription unavailable. Check OpenAI configuration and audio length.",
        );
    }
  }
  return (
    <div className="stage">
      <div className="screen">
        <Canvas slide={slides[index]} index={index} />
      </div>
      <footer>
        <button
          title="Previous slide"
          disabled={!index}
          onClick={() => go(navigate(slides, index, { type: "previous" }))}
        >
          <ChevronLeft />
        </button>
        {index + 1} / {slides.length}
        <button
          title="Next slide"
          disabled={index === slides.length - 1}
          onClick={() => go(navigate(slides, index, { type: "next" }))}
        >
          <ChevronRight />
        </button>
        {practice && (
          <>
            <small>{seconds}s</small>
            {!recording && (
              <button disabled={busy} onClick={record}>
                <Mic />
                Record
              </button>
            )}
            {status}
            <button className="primary" disabled={busy} onClick={finish}>
              <Square />
              {busy ? "Please wait…" : "Finish"}
            </button>
          </>
        )}
        <button title="Exit" onClick={() => close()}>
          <X />
        </button>
      </footer>
    </div>
  );
}
