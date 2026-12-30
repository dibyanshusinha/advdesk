/**
 * Coordinate browser speech recognition, capture pauses and spoken assistant replies
 * in the chosen language. Replies are read only in AdvDesk's own voice
 * (own-voice.js), never in the browser's.
 * Interim speech stays provisional; completed text enters the normal workspace turn flow.
 * Stop/restart guards prevent late recognition events from sending stale or duplicate input.
 */
import { languageOf } from "./languages.js";
import {
  allowSound,
  loadKeptVoice,
  loadOwnVoice,
  onOwnVoice,
  speakWithOwnVoice,
} from "./own-voice.js";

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
    stopSound = null;
  const mode = (voiceMode, status) =>
    update({
      voiceMode,
      voiceWaiting: false,
      ...(status ? { status } : {}),
    });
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
    const speaking = get().voiceMode === "speaking";
    pauseCapture();
    pendingVoiceTurn = false;
    pendingSpeech = null;
    if (get().busy) mode("processing", "Thinking…");
    else mode("paused", speaking && "Your turn · Speak or type");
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
    mode("speaking", "AdvDesk is speaking");
    stopSound = speakWithOwnVoice(text, {
      waiting: () =>
        update({
          voiceWaiting: true,
          status: "Voice is getting ready · Read below or tap to talk",
        }),
      started: () => mode("speaking", "AdvDesk is speaking"),
      done,
      failed: (heard) =>
        unavailable(
          heard
            ? "The voice stopped · Read the rest below"
            : "The voice is not available · Read the reply below",
        ),
    });
  }
  /** For people who find reading hard: say what the box before speaking says. */
  function readNotice() {
    if (get().preferences.voice)
      speak(languageOf(get().preferences.language).notice.join(" "));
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
      active = false;
      update({ dialog: "voice-consent" });
      readNotice();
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
  /**
   * From a tap: allow sound, and get AdvDesk's own voice ready if replies are spoken.
   * The language is chosen in the consent box, so nothing is downloaded before that
   * unless a message is sent.
   */
  function prepare(download = get().voiceConsent) {
    if (!get().preferences.voice) return;
    allowSound();
    if (download) loadOwnVoice(get().preferences.language);
  }
  onOwnVoice(({ state, percent }) =>
    update({ ownVoice: state, ownVoicePercent: percent ?? 0 }),
  );
  if (get().preferences.voice) loadKeptVoice(get().preferences.language);
  return {
    prepare,
    stop,
    speak,
    finishResponse,
    toggle() {
      prepare();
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
      prepare();
      try {
        localStorage.setItem("advdesk-voice-consent", "true");
      } catch {
        /* Consent is asked again next time if storage is unavailable. */
      }
      active = true;
      speak(languageOf(get().preferences.language).intro);
    },
    beginResponse() {
      prepare(true);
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
        // Don't finish a message in the old language.
        if (get().voiceMode === "speaking") stop();
        prepare();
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
