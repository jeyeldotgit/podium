import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AudioLines, Mic, MicOff, Power, Square, Volume2 } from "lucide-react";
import { startVoice, type VoiceState } from "@/lib/voice-session";
import type { Slide } from "@/lib/deck";

type Props = {
  slides: Slide[];
  index: number;
  seconds: number;
  go: (index: number) => void;
  highlight: (id: string | null) => void;
  audience: Window | null;
};
export default function VoiceControls({
  slides,
  index,
  seconds,
  go,
  highlight,
  audience,
}: Props) {
  const [status, set] = useState<{ state: VoiceState; detail: string }>({
    state: "Off",
    detail: "",
  });
  const session = useRef<ReturnType<typeof startVoice> | null>(null);
  const current = useRef({ index, audience });
  const elapsed = useRef(seconds);
  const recent = useRef([index + 1]);
  useLayoutEffect(() => {
    elapsed.current = seconds;
  }, [seconds]);
  const [trace, setTrace] = useState("");
  useLayoutEffect(() => {
    if (
      index !== current.current.index ||
      audience !== current.current.audience
    )
      session.current?.stop();
    if (recent.current.at(-1) !== index + 1)
      recent.current = [...recent.current.slice(-7), index + 1];
    current.current = { index, audience };
  }, [index, audience]);
  useEffect(() => () => session.current?.close(), []);
  function start() {
    setTrace("");
    session.current = startVoice({
      context: () => ({
        slides,
        index: current.current.index,
        elapsedSeconds: elapsed.current,
        recentSlides: recent.current,
        navigateTo: (i) => {
          current.current.index = i;
          go(i);
        },
        highlight,
      }),
      trace: setTrace,
      audience: () => current.current.audience,

      update: (state, detail) => set({ state, detail }),
    });
  }
  const { state, detail } = status;
  const active =
    state === "Thinking" || state === "Speaking" || state === "Preparing";
  return (
    <div className="voice-bar live-line">
      <span
        className={
          "voice-state live-line" + (state !== "Off" ? " voice-on" : "")
        }
        role="status"
      >
        <AudioLines />
        {state === "Off" ? "AI voice" : state}
      </span>
      <span className="voice-help">
        {detail ||
          (state === "Off"
            ? "Voice sends mic audio and requested slide text to OpenAI. AI speech plays aloud."
            : state === "Connecting"
              ? "Allow microphone access to connect."
              : state === "Muted"
                ? "Microphone muted."
                : "Ask in Taglish, Filipino or English. Speak to interrupt.")}
      </span>
      {state !== "Off" && trace && trace !== "standby" && (
        <small className="tool-trace" title={trace}>
          {trace}
        </small>
      )}
      <div className="spacer" />
      {state === "Off" ? (
        <button className="primary" onClick={start}>
          <Mic />
          Start voice
        </button>
      ) : (
        <>
          {state !== "Connecting" && (
            <>
              <button
                title={
                  state === "Muted" ? "Unmute microphone" : "Mute microphone"
                }
                onClick={() => session.current?.mute()}
              >
                {state === "Muted" ? <MicOff /> : <Mic />}
                {state === "Muted" ? "Unmute" : "Mute"}
              </button>
              {active ? (
                <button
                  className="end-show"
                  onClick={() => session.current?.stop()}
                >
                  <Square />
                  Take over
                </button>
              ) : (
                <button
                  disabled={state !== "Listening"}
                  onClick={() => session.current?.explain()}
                >
                  <Volume2 />
                  Explain aloud
                </button>
              )}
            </>
          )}
          <button onClick={() => session.current?.close()}>
            <Power />
            {state === "Connecting" ? "Cancel" : "End voice"}
          </button>
        </>
      )}
    </div>
  );
}
