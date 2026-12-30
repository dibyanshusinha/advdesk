/**
 * AdvDesk's own voice, made on the person's device by /voice/worker.js. It has one model
 * for English letters (also used for Hinglish) and one for Hindi script. The first use of
 * each downloads it and the browser keeps it. A reply waits for that rather than being
 * read in another voice; the greetings are ready-made clips, so they play at once.
 */
import { LANGUAGES } from "./languages.js";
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
    // Lets the last word fade out instead of cutting it.
    framesAfterEnd: 4,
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
// Longest silence from the engine before giving up on a reply.
const PATIENCE_MS = 20000;
const keptFlag = (name) => `advdesk-own-voice-${name}`;

let context,
  requests = 0,
  wanted = "latin",
  current = null;
// Per model: { worker, state } with state loading, ready or unavailable.
const engines = {};
const listeners = new Set();

/** Tell the page about the model being waited for, or else the chosen language's. */
function publish() {
  const engine =
    current?.engine?.state === "loading" ? current.engine : engines[wanted];
  const value = { state: engine?.state ?? "off", percent: engine?.percent };
  for (const listener of listeners) listener(value);
}
/** Follow a download: { state, percent }. */
export const onOwnVoice = (listener) => listeners.add(listener);

const modelFor = (text) => (/[\u0900-\u097f]/.test(text) ? "hindi" : "latin");

/** Browsers only allow sound after a tap, so call this from the person's own action. */
export function allowSound() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  context ||= new Context();
  if (context.state !== "running") context.resume().catch(() => {});
}

/** Load what an earlier visit already downloaded for this language. */
export function loadKeptVoice(language) {
  const name = (wanted = language === "hindi" ? "hindi" : "latin");
  try {
    if (localStorage.getItem(keptFlag(name)) === MODELS[name].url) load(name);
  } catch {
    /* It loads when the voice is first needed. */
  }
}

/** Get the voice ready for a language, dropping another's unfinished download. */
export function loadOwnVoice(language) {
  wanted = language === "hindi" ? "hindi" : "latin";
  for (const [name, engine] of Object.entries(engines)) {
    if (name === wanted || engine.state !== "loading") continue;
    if (current?.engine === engine) continue;
    engine.worker.terminate();
    delete engines[name];
  }
  load(wanted);
  publish();
}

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
  const engine = (engines[name] = { state: "loading", percent: 0 });
  publish();
  const fail = () => {
    engine.worker?.terminate();
    // The next reply tries again.
    delete engines[name];
    if (current?.engine === engine) current.fail();
    publish();
  };
  engine.worker = new Worker(new URL("worker.js", base));
  engine.worker.onerror = fail;
  engine.worker.onmessage = ({ data }) => {
    if (data.type === "progress") {
      const next = Math.min(99, Math.floor((data.loaded / data.total) * 100));
      if (next === engine.percent) return;
      engine.percent = next;
      publish();
    } else if (data.type === "ready") {
      engine.state = "ready";
      publish();
      if (current?.engine === engine) current.begin();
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
 * Read `text` aloud. Returns stop(). Calls started() at the first sound, then done(), or
 * failed(heard) where `heard` says whether part of it was played, unless stopped first.
 * If the voice is still being downloaded, it calls waiting() and speaks once it can.
 */
export function speakWithOwnVoice(text, { waiting, started, done, failed }) {
  const id = ++requests;
  const sources = new Set();
  const held = [];
  let over = false,
    complete = false,
    asked = false,
    next = 0,
    patience;
  const end = () => {
    over = true;
    clearTimeout(patience);
    if (current !== request) return;
    current = null;
    publish();
  };
  const stop = () => {
    if (over) return;
    end();
    if (asked) request.engine.worker.postMessage({ type: "stop" });
    for (const source of sources) source.stop();
  };
  const fail = () => {
    if (over) return;
    const heard = next > 0;
    stop();
    failed(heard);
  };
  const finish = () => {
    if (over || !complete || sources.size) return;
    end();
    done();
  };
  const expectMore = () => {
    clearTimeout(patience);
    patience = setTimeout(fail, PATIENCE_MS);
  };
  function play(buffer) {
    if (!next) started();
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
  }
  function playSamples(data) {
    const buffer = context.createBuffer(1, data.length, RATE);
    buffer.copyToChannel(data, 0);
    play(buffer);
  }
  async function playClip(file) {
    const response = await fetch(new URL(`voice/${file}`, document.baseURI));
    if (!response.ok) throw new Error("The greeting is missing");
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    if (over) return;
    complete = true;
    play(buffer);
  }
  const request = {
    id,
    engine: null,
    fail,
    begin() {
      if (over || asked) return;
      asked = true;
      expectMore();
      request.engine.worker.postMessage({
        type: "speak",
        id,
        text: spokenText(text),
      });
    },
    receive({ type, data, speed }) {
      if (over) return;
      if (type === "error") return fail();
      if (type === "end") {
        clearTimeout(patience);
        complete = true;
        // Slower than it is spoken: from now on finish making it before playing it.
        request.engine.slow = speed < 1.1;
        held.forEach(playSamples);
        return finish();
      }
      expectMore();
      if (request.engine.slow) held.push(data);
      else playSamples(data);
    },
  };
  function useEngine() {
    if (over) return;
    const name = modelFor(text);
    load(name);
    request.engine = engines[name];
    if (!request.engine) return fail();
    if (request.engine.state === "ready") request.begin();
    else {
      publish();
      waiting();
    }
  }
  current = request;
  allowSound();
  const clip = LANGUAGES.find(({ intro }) => intro === text)?.clip;
  if (!context) setTimeout(fail);
  else
    context
      .resume()
      .then(
        () => over || (clip ? playClip(clip).catch(useEngine) : useEngine()),
      )
      .catch(fail);
  return stop;
}
