/**
 * Coordinate browser speech recognition, capture pauses and spoken assistant replies.
 * Interim speech stays provisional; completed text enters the normal workspace turn flow.
 * Stop/restart guards prevent late recognition events from sending stale or duplicate input.
 */
import { intro } from "../workspace/session.js";

// Follow the browser's language; fall back to Indian English.
const speechLanguage = () => navigator.language || "en-IN";

// Browser resources live outside render state; every callback checks session ownership.
export function createVoiceController({ get, update, add, respond }) {
  let recognition,
    restart,
    turnTimer,
    active = false,
    listening = false;
  let pendingVoiceTurn = false,
    pendingSpeech = null,
    generation = 0;
  const mode = (voiceMode, status) =>
    update({ voiceMode, ...(status ? { status } : {}) });
  function pauseCapture() {
    active = false;
    listening = false;
    clearTimeout(restart);
    clearTimeout(turnTimer);
    recognition?.abort();
    generation++;
    window.speechSynthesis?.cancel();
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
    const current = ++generation;
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      if (active) start();
      else
        mode(
          "paused",
          "Read the reply · Speech is unavailable in this browser",
        );
      return;
    }
    window.speechSynthesis.cancel();
    const chunks = [];
    let remaining = text.trim();
    while (remaining) {
      let end = Math.min(260, remaining.length);
      if (end < remaining.length) {
        const space = remaining.lastIndexOf(" ", end);
        if (space > 100) end = space;
      }
      chunks.push(remaining.slice(0, end));
      remaining = remaining.slice(end).trim();
    }
    mode("speaking", "AdvDesk is speaking");
    function play(index) {
      if (current !== generation || get().voiceMode !== "speaking") return;
      if (index >= chunks.length) {
        // A message replayed while a reply is pending must not claim it is the user's turn.
        if (get().busy) mode("processing", "Thinking…");
        else if (active && !document.hidden) start();
        else mode("paused", "Your turn · Speak or type");
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.lang = speechLanguage();
      utterance.rate = 0.95;
      utterance.onend = () => play(index + 1);
      utterance.onerror = () => {
        if (current !== generation) return;
        if (active) start();
        else mode("paused", "Speech unavailable · You can read the reply");
      };
      window.speechSynthesis.speak(utterance);
    }
    play(0);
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
    recognition.lang = speechLanguage();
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
      speak(intro);
    },
    beginResponse() {
      clearTimeout(turnTimer);
      clearTimeout(restart);
      pendingVoiceTurn = false;
      listening = false;
      recognition?.abort();
      generation++;
      window.speechSynthesis?.cancel();
      update({ listening: false, liveTranscript: "", sendAnswer: false });
    },
    preferenceChanged() {
      if (!get().preferences.voice) {
        pendingSpeech = null;
        generation++;
        window.speechSynthesis?.cancel();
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
