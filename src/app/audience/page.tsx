"use client";
import { useState, useEffect } from "react";
import { Canvas } from "@/components/slide";
import type { AudienceFrame } from "@/lib/live";

export default function Audience() {
  const [frame, setFrame] = useState<AudienceFrame>();
  useEffect(() => {
    document.title = "Podium — Audience";
    const host = window.opener;
    if (!host) return;
    function receive(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== host) return;
      if (event.data?.type === "podium:frame") {
        setFrame(event.data);
        host.postMessage("podium:ready", location.origin);
      }
    }
    const offline = () => host.postMessage("podium:offline", location.origin);
    function key(event: KeyboardEvent) {
      if (event.metaKey || event.altKey || event.ctrlKey) return;
      if (event.key.toLowerCase() === "b" && !event.repeat)
        host.postMessage("podium:blackout", location.origin);
      if (
        event.key === "ArrowRight" ||
        event.key === " " ||
        event.key === "ArrowLeft"
      ) {
        event.preventDefault();
        host.postMessage(
          event.key === "ArrowLeft" ? "podium:previous" : "podium:next",
          location.origin,
        );
      }
    }
    const check = setInterval(() => {
      if (host.closed) {
        setFrame(undefined);
        window.close();
      }
    }, 1000);
    window.addEventListener("pagehide", offline);
    window.addEventListener("message", receive);
    window.addEventListener("keydown", key);
    host.postMessage("podium:request", location.origin);
    return () => {
      clearInterval(check);
      window.removeEventListener("pagehide", offline);
      window.removeEventListener("message", receive);
      window.removeEventListener("keydown", key);
    };
  }, []);
  return (
    <div
      className="audience-view"
      onDoubleClick={() => {
        if (document.fullscreenElement) void document.exitFullscreen();
        else
          void document.documentElement.requestFullscreen?.().catch(() => {});
      }}
    >
      <audio aria-hidden="true" />
      {frame?.slide && (
        <div>
          <Canvas
            slide={{ ...frame.slide, notes: "" }}
            index={frame.index}
            highlight={frame.highlight}
          />
        </div>
      )}
    </div>
  );
}
