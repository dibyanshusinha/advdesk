/** Read a reply aloud with the best voice installed in the browser. */

/** Whole sentences where possible, so the voice does not drop in the middle of one. */
function sentences(text, limit = 260) {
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

/** Returns stop(). Calls done() or failed() unless it was stopped first. */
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
