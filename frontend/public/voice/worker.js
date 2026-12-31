/**
 * Speaks text on this device in AdvDesk's own voice, with no speech service involved.
 * Ported from Voice Studio (speech-inference.worker.js): the same Pocket TTS models and
 * maths. It downloads the models once, keeps them in the browser and sends back mono PCM.
 *
 * In:  { type: "load", bundle } | { type: "speak", id, text } | { type: "stop" }
 * Out: { type: "progress", loaded, total } | { type: "ready" } | { type: "audio", id, data }
 *      | { type: "end", id, speed } | { type: "error", id?, message }
 * `bundle` is described in own-voice.js. `speed` is seconds of speech made per second.
 */
/* global ort */
importScripts("./ort/ort.min.js");

const CACHE = "advdesk-voice";
const MAX_FRAMES = 500;
const GAP_SECONDS = 0.25;
const FIRST_FRAMES = 3;
const NEXT_FRAMES = 12;

let bundle, meta, tokenizer, startOfVoice, voiceState;
const models = {};
// Only the latest request may speak; the one before it is waited for, as they share models.
let wanted = null;
let running = Promise.resolve();

self.onmessage = async ({ data }) => {
  if (data.type === "stop") wanted = null;
  if (data.type === "load")
    try {
      await load(data.bundle);
      postMessage({ type: "ready" });
    } catch (error) {
      postMessage({ type: "error", message: String(error?.message || error) });
    }
  if (data.type === "speak") {
    wanted = data.id;
    const before = running;
    running = before.then(() => speak(data.id, data.text));
  }
};

/* Loading */

/** A complete file from the browser's store, or downloaded into it. */
async function file(name, onBytes) {
  const url = `${bundle.url}/${name}`;
  const cache = await caches.open(CACHE).catch(() => null);
  const kept = await cache?.match(url).catch(() => null);
  if (kept) {
    const buffer = await kept.arrayBuffer();
    onBytes?.(buffer.byteLength);
    return buffer;
  }
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(`Voice download failed (${response.status})`);
  const parts = [];
  for (const reader = response.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    onBytes?.(value.length);
  }
  const blob = new Blob(parts);
  // Only whole files are kept. A full disk or private window must not stop the voice.
  await cache?.put(url, new Response(blob)).catch(() => {});
  return blob.arrayBuffer();
}

async function load(value) {
  bundle = value;
  const safari =
    /^((?!chrome|android).)*safari/i.test(navigator.userAgent) ||
    /iPad|iPhone|iPod/.test(navigator.userAgent);
  ort.env.wasm.wasmPaths = new URL("./ort/", self.location.href).href;
  ort.env.logLevel = "error";
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  // Safari and iPhones run out of memory with the faster settings.
  ort.env.wasm.simd = !safari;
  const options = {
    executionProviders: ["wasm"],
    graphOptimizationLevel: safari ? "disabled" : "all",
    ...(safari ? { enableCpuMemArena: false, enableMemPattern: false } : {}),
  };
  let loaded = 0;
  const onBytes = (bytes) => {
    loaded += bytes;
    postMessage({ type: "progress", loaded, total: bundle.bytes });
  };
  meta = JSON.parse(new TextDecoder().decode(await file("bundle.json")));
  // The Hindi models do not list their starting state, so this site does.
  if (bundle.states) {
    const response = await fetch(bundle.states);
    if (!response.ok) throw new Error("The voice state file is missing");
    Object.assign(meta, await response.json());
  }
  // One at a time, to keep memory low.
  for (const [name, path] of Object.entries(bundle.models)) {
    const buffer = await file(path, onBytes);
    try {
      models[name] = await ort.InferenceSession.create(buffer, options);
    } catch (error) {
      // A damaged file must not be used again on the next try.
      await caches
        .open(CACHE)
        .then((cache) => cache.delete(`${bundle.url}/${path}`))
        .catch(() => {});
      throw error;
    }
  }
  importScripts("./tokenizer.js");
  tokenizer = new self.SentencePieceProcessor();
  await tokenizer.loadFromArrayBuffer(await file(meta.tokenizer_file));
  startOfVoice = meta.bos_before_voice_file
    ? readNpy(await file(meta.bos_before_voice_file))
    : null;
  await loadVoice();
}

function readNpy(buffer) {
  const view = new DataView(buffer);
  const long = view.getUint8(6) !== 1;
  const start = long ? 12 : 10;
  const length = long ? view.getUint32(8, true) : view.getUint16(8, true);
  const header = new TextDecoder().decode(
    new Uint8Array(buffer, start, length),
  );
  const shape = header
    .match(/\(\s*([0-9,\s]+)\)/)[1]
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map(Number);
  return { data: new Float32Array(buffer.slice(start + length)), shape };
}

/** Prepare the advocate's voice once; every sentence starts from this state. */
async function loadVoice() {
  const response = await fetch(bundle.voice.url);
  if (!response.ok) throw new Error("The voice file is missing");
  let data = new Float32Array(await response.arrayBuffer());
  let [, frames] = bundle.voice.shape;
  if (meta.insert_bos_before_voice && startOfVoice) {
    const joined = new Float32Array(startOfVoice.data.length + data.length);
    joined.set(startOfVoice.data);
    joined.set(data, startOfVoice.data.length);
    data = joined;
    frames += startOfVoice.shape[1];
  }
  const state = initialState(meta.flow_lm_state_manifest);
  const result = await models.main.run({
    sequence: floats([], [1, 0, meta.latent_dim]),
    text_embeddings: floats(data, [1, frames, bundle.voice.shape[2]]),
    ...state,
  });
  advance(state, result, meta.flow_lm_state_manifest);
  voiceState = state;
}

/* Model state */

const floats = (data, shape) =>
  new ort.Tensor(
    "float32",
    data instanceof Float32Array ? data : new Float32Array(data),
    shape,
  );

function initialState(manifest) {
  const state = {};
  for (const { input_name, dtype, shape, fill } of manifest) {
    const size = shape.reduce((a, b) => a * b, 1);
    const data =
      dtype === "int64"
        ? new BigInt64Array(size)
        : dtype === "bool"
          ? new Uint8Array(size)
          : dtype === "float16"
            ? new (self.Float16Array || Uint16Array)(size)
            : new Float32Array(size);
    if (fill === "ones" && dtype !== "int64") data.fill(1);
    if (fill === "nan" && dtype === "float32") data.fill(NaN);
    state[input_name] = new ort.Tensor(dtype, data, shape);
  }
  return state;
}

function advance(state, result, manifest) {
  for (const { input_name, output_name } of manifest)
    state[input_name] = result[output_name];
}

/* Text */

const tokens = (text) => tokenizer.encodeIds(text);

/** Sentences joined up to the size the model reads well in one go. */
function passages(text) {
  if (bundle.clauses) return clauses(text);
  let prompt = text.replace(/\s+/g, " ").trim();
  if (!prompt) return [];
  if (meta.remove_semicolons) prompt = prompt.replaceAll(";", ",");
  prompt = prompt[0].toUpperCase() + prompt.slice(1);
  if (/[\p{L}\p{N}]$/u.test(prompt)) prompt += ".";
  if (meta.pad_with_spaces_for_short_inputs && prompt.split(" ").length < 5)
    prompt = `        ${prompt}`;
  // A stop inside a number, such as 2.5, does not end a sentence.
  return fit(prompt.split(/(?<=[.!?]["')\]]*)\s+(?=\S)/), true);
}

/** The Hindi model stumbles on punctuation: read each clause and pause between them. */
const clauses = (text) =>
  fit(
    text
      .split(/[।.,;:?!–—]+(?=\s|$)|\n+/u)
      .map((clause) =>
        clause
          .replace(/["“”'()[\]।?!]/gu, " ")
          .replace(/\s+/g, " ")
          .trim(),
      )
      .filter(Boolean),
    false,
  );

/** Pieces no longer than the model takes, joining short sentences when `join` is set. */
function fit(pieces, join) {
  const limit = Number(meta.max_token_per_chunk || 50);
  const result = [];
  let current = "";
  const flush = () => {
    if (current.trim()) result.push(current);
    current = "";
  };
  for (const sentence of pieces) {
    if (!join) flush();
    const joined = current ? `${current} ${sentence}` : sentence;
    if (tokens(joined).length <= limit) {
      current = joined;
      continue;
    }
    flush();
    // Too long on its own: break it between words.
    for (const word of sentence.split(" ")) {
      const longer = current ? `${current} ${word}` : word;
      if (current && tokens(longer).length > limit) flush();
      current = current ? `${current} ${word}` : word;
    }
  }
  flush();
  return result;
}

/* Speaking */

async function speak(id, text) {
  const started = performance.now();
  let seconds = 0;
  const send = (data) => {
    for (let i = 0; i < data.length; i++)
      data[i] = Math.max(-0.98, Math.min(0.98, data[i] * bundle.gain));
    seconds += data.length / meta.sample_rate;
    postMessage({ type: "audio", id, data }, [data.buffer]);
  };
  try {
    const parts = passages(text);
    for (const [index, part] of parts.entries()) {
      if (wanted !== id) return;
      if (index)
        send(new Float32Array(Math.floor(GAP_SECONDS * meta.sample_rate)));
      await speakPassage(id, part, index === 0, send);
    }
    if (wanted !== id) return;
    const speed = seconds / ((performance.now() - started) / 1000);
    postMessage({ type: "end", id, speed });
  } catch (error) {
    if (wanted === id)
      postMessage({ type: "error", id, message: String(error?.message) });
  }
}

function noise(size, temperature) {
  const spread = Math.sqrt(temperature);
  return Float32Array.from(
    { length: size },
    () =>
      Math.sqrt(-2 * Math.log(1 - Math.random())) *
      Math.cos(2 * Math.PI * Math.random()) *
      spread,
  );
}

async function speakPassage(id, text, first, send) {
  const size = meta.latent_dim;
  const flow = { ...voiceState };
  const decoder = initialState(meta.mimi_state_manifest);
  const nothing = floats([], [1, 0, size]);
  const noText = floats([], [1, 0, meta.conditioning_dim]);
  const ids = tokens(text);
  const embedded = await models.text.run({
    token_ids: new ort.Tensor(
      "int64",
      BigInt64Array.from(ids, (value) => BigInt(value)),
      [1, ids.length],
    ),
  });
  const words = embedded[models.text.outputNames[0]];
  advance(
    flow,
    await models.main.run({
      sequence: nothing,
      text_embeddings:
        words.dims.length === 2
          ? floats(words.data, [1, ...words.dims])
          : words,
      ...flow,
    }),
    meta.flow_lm_state_manifest,
  );
  const framesAfterEnd = Number(
    bundle.framesAfterEnd ??
      meta.model_recommended_frames_after_eos ??
      (text.trim().split(/\s+/).length <= 4 ? 3 : 1),
  );
  const waiting = [];
  let last = floats(new Float32Array(size).fill(NaN), [1, 1, size]);
  let endedAt = null;
  for (let step = 0; step < MAX_FRAMES; step++) {
    // Let a stop message in.
    if (step % 4 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    if (wanted !== id) return;
    const result = await models.main.run({
      sequence: last,
      text_embeddings: noText,
      ...flow,
    });
    advance(flow, result, meta.flow_lm_state_manifest);
    if (endedAt === null && result.eos_logit.data[0] > bundle.endAbove)
      endedAt = step;
    const finished =
      (endedAt !== null && step >= endedAt + framesAfterEnd) ||
      step === MAX_FRAMES - 1;
    const latent = noise(size, bundle.temperature);
    const { flow_dir } = await models.flow.run({
      c: bundle.flatConditioning
        ? floats(result.conditioning.data, [meta.conditioning_dim])
        : result.conditioning,
      s: floats([0], [1, 1]),
      t: floats([1], [1, 1]),
      x: floats(latent, [1, size]),
    });
    for (let i = 0; i < size; i++) latent[i] += flow_dir.data[i];
    waiting.push(latent);
    last = floats(latent, [1, 1, size]);
    // A few frames first so speech starts quickly, then larger pieces.
    if (!finished && waiting.length < (first ? FIRST_FRAMES : NEXT_FRAMES))
      continue;
    first = false;
    const frames = new Float32Array(waiting.length * size);
    waiting.forEach((frame, i) => frames.set(frame, i * size));
    const decoded = await models.decoder.run({
      latent: floats(frames, [1, waiting.length, size]),
      ...decoder,
    });
    advance(decoder, decoded, meta.mimi_state_manifest);
    waiting.length = 0;
    if (wanted !== id) return;
    send(new Float32Array(decoded[models.decoder.outputNames[0]].data));
    if (finished) return;
  }
}
