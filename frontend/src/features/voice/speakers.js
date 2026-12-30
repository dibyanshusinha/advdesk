/**
 * Two ways to read a reply aloud. The natural voice plays speech as it arrives from the
 * server; the browser's own voice is used when that is not set up or not available.
 * Each returns stop(), and calls done() or failed() unless it was stopped first.
 */
import { speech } from "../../shared/api.js";

const RATE = 24000;
const FIRST_SOUND_MS = 12000;
const KEPT_REPLIES = 6;
let context;
// Recent audio, so that playing a message again does not generate it again.
const kept = new Map();

/** Browsers only allow sound after a tap, so call this from the person's own action. */
export function allowSound() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  context ||= new Context();
  if (context.state !== "running") context.resume().catch(() => {});
}

export const canPlaySound = () =>
  Boolean(window.AudioContext || window.webkitAudioContext);

/** failed(heard) says whether part of the reply had already been heard. */
export function speakNaturally(body, { done, failed }) {
  const key = JSON.stringify(body);
  const controller = new AbortController();
  const sources = new Set();
  let ended = false,
    received = false,
    finished = false,
    next = 0,
    odd = null;
  const stop = () => {
    ended = true;
    clearTimeout(slow);
    controller.abort();
    for (const source of sources) source.stop();
    sources.clear();
  };
  const fail = () => {
    if (ended) return;
    stop();
    failed(received);
  };
  const slow = setTimeout(fail, FIRST_SOUND_MS);
  const finish = () => {
    if (ended || !finished || sources.size) return;
    ended = true;
    done();
  };
  function schedule(bytes) {
    // A 16-bit sample can be split between two chunks.
    if (odd !== null) bytes = Uint8Array.of(odd, ...bytes);
    odd = bytes.length % 2 ? bytes.at(-1) : null;
    const samples = bytes.length >> 1;
    if (!samples) return;
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    const buffer = context.createBuffer(1, samples, RATE);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples; i++)
      channel[i] = view.getInt16(i * 2, true) / 32768;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.onended = () => {
      sources.delete(source);
      finish();
    };
    // A short lead hides uneven arrival; later chunks follow without a gap.
    next = Math.max(next, context.currentTime + 0.15);
    source.start(next);
    next += buffer.duration;
    sources.add(source);
  }
  (async () => {
    try {
      allowSound();
      await context.resume();
      if (ended) return;
      const chunks = [];
      for await (const chunk of kept.get(key) ||
        speech(body, controller.signal)) {
        if (ended) return;
        received = true;
        clearTimeout(slow);
        chunks.push(chunk);
        schedule(chunk);
      }
      if (ended) return;
      if (!received) return fail();
      kept.delete(key);
      kept.set(key, chunks);
      if (kept.size > KEPT_REPLIES) kept.delete(kept.keys().next().value);
      finished = true;
      finish();
    } catch {
      fail();
    }
  })();
  return stop;
}

/** Whole sentences where possible, so the voice does not drop in the middle of one. */
export function sentences(text, limit = 260) {
  const chunks = [];
  for (const sentence of text.match(/[^.!?।\n]+[.!?।\n]*\s*/g) || [text]) {
    let rest = sentence.trim();
    if (!rest) continue;
    if (chunks.length && chunks.at(-1).length + rest.length < limit) {
      chunks[chunks.length - 1] += ` ${rest}`;
      continue;
    }
    while (rest.length > limit) {
      const space = rest.lastIndexOf(" ", limit);
      const end = space > 100 ? space : limit;
      chunks.push(rest.slice(0, end));
      rest = rest.slice(end).trim();
    }
    if (rest) chunks.push(rest);
  }
  return chunks;
}

/** The best installed voice for a language: better ones say so in their name. */
function browserVoice(lang) {
  const same = (voice) => voice.lang.replace("_", "-") === lang;
  const voices = (window.speechSynthesis.getVoices?.() || []).filter(same);
  return (
    voices.find((v) => /natural|premium|enhanced|neural|siri/i.test(v.name)) ||
    voices.find((v) => /google/i.test(v.name)) ||
    voices[0]
  );
}

export const canUseBrowserVoice = () =>
  Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);

export function speakWithBrowser(text, lang, { done, failed }) {
  const synthesis = window.speechSynthesis;
  const chunks = sentences(text);
  const voice = browserVoice(lang);
  let ended = false;
  synthesis.cancel();
  const play = (index) => {
    if (ended) return;
    if (index >= chunks.length) {
      ended = true;
      return done();
    }
    const utterance = new SpeechSynthesisUtterance(chunks[index]);
    utterance.lang = lang;
    if (voice) utterance.voice = voice;
    utterance.rate = 0.92;
    utterance.onend = () => play(index + 1);
    utterance.onerror = () => {
      if (ended) return;
      ended = true;
      failed();
    };
    synthesis.speak(utterance);
  };
  play(0);
  return () => {
    ended = true;
    synthesis.cancel();
  };
}
