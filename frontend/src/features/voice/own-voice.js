/**
 * AdvDesk's own voice, made on the person's device by /voice/worker.js. The first use
 * downloads the voice (about 125 MB) and the browser keeps it. Until it is ready, and on
 * devices too slow for it, speakers.js reads replies with the browser's voice instead.
 */
const REVISION = "d0c0c79b7712256a32d691c67f20b8ae2e020d00";
const BUNDLE = {
  url: `https://huggingface.co/spaces/KevinAHM/pocket-tts-web/resolve/${REVISION}/onnx/english_2026-04`,
  models: {
    text: "text_conditioner_int8.onnx",
    main: "flow_lm_main_int8.onnx",
    flow: "flow_lm_flow_int8.onnx",
    decoder: "mimi_decoder_int8.onnx",
  },
  bytes: 125360000,
  // The voice itself: Voice Studio's embedding of the advocate's reference clip.
  voice: { file: "advocate.f32", shape: [1, 125, 1024] },
  endAbove: -4,
  temperature: 0.7,
};
const RATE = 24000;
const READY_FLAG = "advdesk-own-voice";
const FIRST_SOUND_MS = 10000;

let worker,
  context,
  state = "off", // off, loading, ready or unavailable
  requests = 0,
  current = null;
const listeners = new Set();

const publish = (value) => {
  for (const listener of listeners) listener(value);
};
/** Follow the download: { state, percent }. */
export const onOwnVoice = (listener) => listeners.add(listener);

/** The model reads English letters only; Hindi script goes to the browser's voice. */
export const canReadAloud = (text) =>
  state === "ready" && !/[\u0900-\u097f]/.test(text);

/** Browsers only allow sound after a tap, so call this from the person's own action. */
export function allowSound() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  context ||= new Context();
  if (context.state !== "running") context.resume().catch(() => {});
}

/** Whether an earlier visit already downloaded the voice. */
export function ownVoiceKept() {
  try {
    return localStorage.getItem(READY_FLAG) === REVISION;
  } catch {
    return false;
  }
}

/** Start getting the voice ready, once. */
export function loadOwnVoice() {
  if (
    state !== "off" ||
    !window.isSecureContext ||
    !window.Worker ||
    !window.WebAssembly ||
    !(window.AudioContext || window.webkitAudioContext) ||
    navigator.connection?.saveData
  )
    return;
  state = "loading";
  publish({ state, percent: 0 });
  const base = new URL("voice/", document.baseURI);
  const fail = () => {
    worker?.terminate();
    worker = null;
    state = "unavailable";
    publish({ state });
    current?.fail();
  };
  worker = new Worker(new URL("worker.js", base));
  worker.onerror = fail;
  let percent = 0;
  worker.onmessage = ({ data }) => {
    if (data.type === "progress") {
      const next = Math.min(99, Math.floor((data.loaded / data.total) * 100));
      if (next !== percent) publish({ state, percent: (percent = next) });
    } else if (data.type === "ready") {
      state = "ready";
      publish({ state });
      try {
        localStorage.setItem(READY_FLAG, REVISION);
      } catch {
        /* The next visit starts loading when the voice is first needed. */
      }
    } else if (data.type === "error" && data.id === undefined) fail();
    else if (data.id === current?.id) current.receive(data);
  };
  worker.postMessage({
    type: "load",
    bundle: {
      ...BUNDLE,
      voice: {
        url: new URL(BUNDLE.voice.file, base).href,
        shape: BUNDLE.voice.shape,
      },
    },
  });
}

/**
 * Read `text` aloud. Returns stop(). Calls done(), or failed(heard) where `heard` says
 * whether part of it was already played, unless it was stopped first.
 */
export function speakWithOwnVoice(text, { done, failed }) {
  const id = ++requests;
  const sources = new Set();
  let over = false,
    complete = false,
    next = 0;
  const stop = () => {
    if (over) return;
    over = true;
    clearTimeout(slow);
    if (current === request) current = null;
    worker?.postMessage({ type: "stop" });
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
    fail,
    receive({ type, data, speed }) {
      if (over) return;
      if (type === "error") return fail();
      if (type === "end") {
        complete = true;
        // Speech made slower than it is spoken would stutter: leave it to the browser.
        if (speed < 1.1) state = "unavailable";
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
  context
    .resume()
    .then(() => over || worker.postMessage({ type: "speak", id, text }), fail);
  return stop;
}
