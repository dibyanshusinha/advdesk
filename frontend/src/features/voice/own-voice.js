/**
 * AdvDesk's own voice, made on the person's device by /voice/worker.js. It has one model
 * for English letters (also used for Hinglish) and one for Hindi script. The first use of
 * each downloads it and the browser keeps it. Until it is ready, and on devices too slow
 * for it, speakers.js reads replies with the browser's voice instead.
 */
import { spokenText } from "./spoken-text.js";

const HUGGING_FACE = "https://huggingface.co";
const MODELS = {
  latin: {
    url: `${HUGGING_FACE}/spaces/KevinAHM/pocket-tts-web/resolve/d0c0c79b7712256a32d691c67f20b8ae2e020d00/onnx/english_2026-04`,
    models: {
      text: "text_conditioner_int8.onnx",
      main: "flow_lm_main_int8.onnx",
      flow: "flow_lm_flow_int8.onnx",
      decoder: "mimi_decoder_int8.onnx",
    },
    bytes: 125360000,
    // Voice Studio's embedding of the advocate's designed reference clip.
    voice: { url: "advocate-english.f32", shape: [1, 103, 1024] },
    endAbove: -4,
    temperature: 0.7,
    gain: 0.9,
  },
  hindi: {
    url: `${HUGGING_FACE}/saryps-labs/pocket-tts-hindi/resolve/6bff9c1e776bb90c68dd05c2467c62d1ecdf1b51/onnx`,
    models: {
      text: "text_conditioner.onnx",
      main: "flow_lm_main_int8.onnx",
      flow: "flow_lm_flow_int8.onnx",
      decoder: "mimi_decoder_int8.onnx",
    },
    bytes: 200390809,
    voice: { url: "advocate-hindi.f32", shape: [1, 103, 1024] },
    states: "hindi-states.json",
    clauses: true,
    flatConditioning: true,
    framesAfterEnd: 3,
    endAbove: -1,
    temperature: 0.3,
    // This model runs loud.
    gain: 0.8,
  },
};
const RATE = 24000;
const FIRST_SOUND_MS = 10000;
const keptFlag = (name) => `advdesk-own-voice-${name}`;

let context,
  requests = 0,
  current = null;
// Per model: { worker, state } with state loading, ready or unavailable.
const engines = {};
const listeners = new Set();

const publish = (value) => {
  for (const listener of listeners) listener(value);
};
/** Follow a download: { state, percent }. */
export const onOwnVoice = (listener) => listeners.add(listener);

const modelFor = (text) => (/[\u0900-\u097f]/.test(text) ? "hindi" : "latin");
export const canReadAloud = (text) =>
  engines[modelFor(text)]?.state === "ready";

/** Browsers only allow sound after a tap, so call this from the person's own action. */
export function allowSound() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  context ||= new Context();
  if (context.state !== "running") context.resume().catch(() => {});
}

/** Load what an earlier visit already downloaded for this language. */
export function loadKeptVoice(language) {
  const name = language === "hindi" ? "hindi" : "latin";
  try {
    if (localStorage.getItem(keptFlag(name)) === MODELS[name].url) load(name);
  } catch {
    /* It loads when the voice is first needed. */
  }
}

/** Start getting the voice ready for a language, or for the script of a text. */
export const loadOwnVoice = (language) =>
  load(language === "hindi" ? "hindi" : "latin");
export const loadVoiceFor = (text) => load(modelFor(text));

function load(name) {
  if (
    engines[name] ||
    !window.isSecureContext ||
    !window.Worker ||
    !window.WebAssembly ||
    !(window.AudioContext || window.webkitAudioContext) ||
    navigator.connection?.saveData
  )
    return;
  const model = MODELS[name];
  const base = new URL("voice/", document.baseURI);
  const engine = (engines[name] = { state: "loading" });
  publish({ state: "loading", percent: 0 });
  const fail = () => {
    engine.worker?.terminate();
    engine.worker = null;
    engine.state = "unavailable";
    publish({ state: "unavailable" });
    if (current?.engine === engine) current.fail();
  };
  engine.worker = new Worker(new URL("worker.js", base));
  engine.worker.onerror = fail;
  let percent = 0;
  engine.worker.onmessage = ({ data }) => {
    if (data.type === "progress") {
      const next = Math.min(99, Math.floor((data.loaded / data.total) * 100));
      if (next !== percent)
        publish({ state: "loading", percent: (percent = next) });
    } else if (data.type === "ready") {
      engine.state = "ready";
      publish({ state: "ready" });
      try {
        localStorage.setItem(keptFlag(name), model.url);
      } catch {
        /* The next visit starts loading when the voice is first needed. */
      }
    } else if (data.type === "error" && data.id === undefined) fail();
    else if (data.id === current?.id) current.receive(data);
  };
  const local = (file) => file && new URL(file, base).href;
  engine.worker.postMessage({
    type: "load",
    bundle: {
      ...model,
      states: local(model.states),
      voice: { ...model.voice, url: local(model.voice.url) },
    },
  });
}

/**
 * Read `text` aloud. Returns stop(). Calls done(), or failed(heard) where `heard` says
 * whether part of it was already played, unless it was stopped first.
 */
export function speakWithOwnVoice(text, { done, failed }) {
  const id = ++requests;
  const engine = engines[modelFor(text)];
  const sources = new Set();
  let over = false,
    complete = false,
    next = 0;
  const stop = () => {
    if (over) return;
    over = true;
    clearTimeout(slow);
    if (current === request) current = null;
    engine.worker?.postMessage({ type: "stop" });
    for (const source of sources) source.stop();
  };
  const fail = () => {
    if (over) return;
    const heard = next > 0;
    stop();
    failed(heard);
  };
  const slow = setTimeout(fail, FIRST_SOUND_MS);
  const finish = () => {
    if (over || !complete || sources.size) return;
    over = true;
    if (current === request) current = null;
    done();
  };
  const request = {
    id,
    engine,
    fail,
    receive({ type, data, speed }) {
      if (over) return;
      if (type === "error") return fail();
      if (type === "end") {
        complete = true;
        // Speech made slower than it is spoken would stutter: leave it to the browser.
        if (speed < 1.1) engine.state = "unavailable";
        return finish();
      }
      clearTimeout(slow);
      const buffer = context.createBuffer(1, data.length, RATE);
      buffer.copyToChannel(data, 0);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => {
        sources.delete(source);
        finish();
      };
      // A short lead hides uneven arrival; later pieces follow without a gap.
      next = Math.max(next, context.currentTime + 0.2);
      source.start(next);
      next += buffer.duration;
      sources.add(source);
    },
  };
  current = request;
  allowSound();
  context.resume().then(
    () =>
      over ||
      engine.worker.postMessage({
        type: "speak",
        id,
        text: spokenText(text),
      }),
    fail,
  );
  return stop;
}
