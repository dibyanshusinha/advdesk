/**
 * Own the animated voice canvas and connect its interaction to workspace voice actions.
 */
import { textIn } from "../shared/hindi.js";
import { useEffect, useRef } from "react";
import { draw } from "./voice-orb.js";
import { useWorkspace } from "../app/workspace-context.jsx";

export function VoiceOrb() {
  const { state: s, actions: a } = useWorkspace();
  const t = textIn(s.preferences.language);
  const ref = useRef(null);
  // A reply waiting for its voice is not being spoken yet.
  const mode = s.voiceWaiting ? "paused" : s.voiceMode;
  const reduced = s.preferences.motion;
  useEffect(() => {
    const canvas = ref.current;
    let frame;
    const paint = (time) => {
      draw(canvas, reduced ? 0 : time);
      if (!reduced) frame = requestAnimationFrame(paint);
    };
    const resize = new ResizeObserver(() => {
      if (reduced) draw(canvas, 0);
    });
    resize.observe(canvas);
    frame = requestAnimationFrame(paint);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
    };
  }, [reduced, mode, s.page]);
  const loading = s.preferences.voice && s.ownVoice === "loading";
  return (
    <div className="orb-area">
      <button
        type="button"
        className="orb main-orb orb-control"
        id="microphone"
        aria-label={
          s.listening ? t("Pause voice input") : t("Resume voice input")
        }
        aria-describedby="voice-state"
        aria-pressed={s.listening}
        data-state={mode}
        onClick={a.microphone}
      >
        <canvas
          ref={ref}
          className="wave-canvas"
          data-wave={
            { processing: 0.25, listening: 0.6, speaking: 0.8, paused: 0.1 }[
              mode
            ] ?? 0.35
          }
          aria-hidden="true"
        />
      </button>
      {loading && (
        <div
          className="voice-ring"
          id="own-voice"
          role="progressbar"
          aria-label={t("Voice loading")}
          aria-valuenow={s.ownVoicePercent}
          title={`${t("Voice loading")} ${s.ownVoicePercent}%`}
          style={{ "--loaded": `${s.ownVoicePercent}%` }}
        />
      )}
    </div>
  );
}
