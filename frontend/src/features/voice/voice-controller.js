/**
 * Coordinate browser speech recognition, capture pauses and spoken assistant replies
 * in the chosen language. How a reply is read aloud is in speakers.js.
 * Interim speech stays provisional; completed text enters the normal workspace turn flow.
 * Stop/restart guards prevent late recognition events from sending stale or duplicate input.
 */
import { languageOf } from "./languages.js";
import {
  allowSound,
  canPlaySound,
  canUseBrowserVoice,
  speakNaturally,
  speakWithBrowser,
} from "./speakers.js";

// The server reads replies up to this length (SPEECH_MAX there).
const NATURAL_MAX = 5000;
// After a failure, such as a used-up daily limit, do not make every reply wait for it.
const NATURAL_RETRY_MS = 10 * 60000;

// Browser resources live outside render state; every callback checks session ownership.
export function createVoiceController({ get, update, add, respond }) {
  let recognition,
    restart,
    turnTimer,
    active = false,
    listening = false;
  let pendingVoiceTurn = false,
    pendingSpeech = null,
    generation = 0,
    stopSound = null,
    naturalAfter = 0;
  const mode = (voiceMode, status) =>
    update({ voiceMode, ...(status ? { status } : {}) });
  function silence() {
    generation++;
    stopSound?.();
    stopSound = null;
  }
  function pauseCapture() {
    active = false;
    listening = false;
    clearTimeout(restart);
    clearTimeout(turnTimer);
    recognition?.abort();
    silence();
    update({ listening: false, liveTranscript: "" });
  }
  function stop() {
    pauseCapture();
    pendingVoiceTurn = false;
    pendingSpeech = null;
    if (get().busy) mode("processing", "Thinking…");
    else mode("paused");
  }
  function finishResponse(text) {
    if (get().preferences.voice) {
      if (document.hidden) {
        pendingSpeech = text;
        mode("paused", "Reply ready · Return to hear it");
      } else speak(text);
    } else mode("paused", "Your turn · Speak or type");
  }
  function speak(text) {
    silence();
    const current = generation;
    const { language } = get().preferences;
    const mine = () => current === generation;
    const done = () => {
      if (!mine() || get().voiceMode !== "speaking") return;
      // A message replayed while a reply is pending must not claim it is the user's turn.
      if (get().busy) mode("processing", "Thinking…");
      else if (active && !document.hidden) start();
      else mode("paused", "Your turn · Speak or type");
    };
    const unavailable = (status) => {
      if (!mine()) return;
      if (active) start();
      else mode("paused", status);
    };
    const browserVoice = (status) => {
      if (!mine()) return;
      if (!canUseBrowserVoice())
        return unavailable(
          "Read the reply · Speech is unavailable in this browser",
        );
      mode("speaking", status);
      // Hindi script needs a Hindi voice whatever was chosen.
      const lang = /[\u0900-\u097f]/.test(text)
        ? "hi-IN"
        : languageOf(language).recognition;
      stopSound = speakWithBrowser(text, lang, {
        done,
        failed: () =>
          unavailable("Speech unavailable · You can read the reply"),
      });
    };
    if (
      !get().naturalVoice ||
      !canPlaySound() ||
      text.length > NATURAL_MAX ||
      Date.now() < naturalAfter
    )
      return browserVoice("AdvDesk is speaking");
    mode("speaking", "AdvDesk is speaking");
    stopSound = speakNaturally(
      { text, language },
      {
        done,
        failed(heard) {
          if (!mine()) return;
          naturalAfter = Date.now() + NATURAL_RETRY_MS;
          if (heard) unavailable("The voice stopped · Read the rest below");
          else browserVoice("AdvDesk is speaking · Basic voice for now");
        },
      },
    );
  }
  function start() {
    update({ page: "conversation" });
    active = true;
    const Recognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      active = false;
      mode(
        "paused",
        "Voice input is unavailable in this browser. You can type instead.",
      );
      return;
    }
    if (!get().voiceConsent) {
      update({ dialog: "voice-consent" });
      return;
    }
    if (listening) return;
    recognition = new Recognition();
    recognition.lang = languageOf(get().preferences.language).recognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    const current = recognition,
      finalized = new Set();
    current.onresult = (event) => {
      if (!listening || recognition !== current) return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          if (finalized.has(i)) continue;
          finalized.add(i);
          update({ liveTranscript: "" });
          const text = event.results[i][0].transcript.trim();
          if (
            text &&
            add(text, { fromVoice: true, append: pendingVoiceTurn })
          ) {
            pendingVoiceTurn = true;
            clearTimeout(turnTimer);
            turnTimer = setTimeout(() => respond(), 3500);
          }
        } else {
          clearTimeout(turnTimer);
          update({
            liveTranscript: event.results[i][0].transcript,
            status: "Listening · Tap to pause",
          });
        }
      }
    };
    current.onerror = (event) => {
      if (current !== recognition || !listening || event.error === "no-speech")
        return;
      pauseCapture();
      mode(
        "paused",
        event.error === "not-allowed"
          ? "Microphone permission denied. You can type instead."
          : "Paused · Tap the orb to resume",
      );
    };
    current.onend = () => {
      if (current !== recognition || !listening) return;
      if (
        !active ||
        get().busy ||
        document.hidden ||
        get().page !== "conversation"
      ) {
        listening = false;
        update({ listening: false });
        return;
      }
      restart = setTimeout(() => {
        if (
          current !== recognition ||
          !active ||
          get().busy ||
          document.hidden ||
          get().page !== "conversation"
        )
          return;
        listening = false;
        start();
      }, 300);
    };
    try {
      current.start();
      listening = true;
      update({ listening: true });
      mode("listening", "Listening · Tap to pause");
    } catch {
      pauseCapture();
      mode("paused", "Could not start voice input. You can type instead.");
    }
  }
  return {
    stop,
    speak,
    finishResponse,
    toggle() {
      allowSound();
      if (get().voiceMode === "speaking") {
        pauseCapture();
        start();
      } else if (listening) {
        const captured = pendingVoiceTurn;
        stop();
        update({
          sendAnswer: captured,
          status: captured
            ? "Answer captured · Send it or keep speaking"
            : "Paused · Tap to resume",
        });
      } else start();
    },
    allow() {
      update({ voiceConsent: true, dialog: null });
      try {
        localStorage.setItem("advdesk-voice-consent", "true");
      } catch {
        /* Consent is asked again next time if storage is unavailable. */
      }
      active = true;
      allowSound();
      speak(languageOf(get().preferences.language).intro);
    },
    beginResponse() {
      if (get().preferences.voice) allowSound();
      clearTimeout(turnTimer);
      clearTimeout(restart);
      pendingVoiceTurn = false;
      listening = false;
      recognition?.abort();
      silence();
      update({ listening: false, liveTranscript: "", sendAnswer: false });
    },
    preferenceChanged(key) {
      if (key === "language") {
        if (!listening) return;
        // Listen again in the new language; words already captured are still sent.
        pauseCapture();
        start();
        if (pendingVoiceTurn) turnTimer = setTimeout(() => respond(), 3500);
        return;
      }
      if (!get().preferences.voice) {
        pendingSpeech = null;
        silence();
        if (get().voiceMode === "speaking") {
          if (active) start();
          else mode("paused");
        }
      }
    },
    visibility() {
      if (!document.hidden) {
        if (
          pendingSpeech &&
          get().preferences.voice &&
          get().page !== "welcome"
        ) {
          const text = pendingSpeech;
          pendingSpeech = null;
          speak(text);
        }
        return;
      }
      if (
        get().voiceMode === "speaking" &&
        get().preferences.voice &&
        get().turns.at(-1)?.role === "assistant"
      )
        pendingSpeech = get().turns.at(-1).content;
      pauseCapture();
      if (get().busy) mode("processing");
      else if (get().turns.at(-1)?.role === "user") respond();
      else mode("paused", "Microphone paused while you are away");
    },
  };
}
