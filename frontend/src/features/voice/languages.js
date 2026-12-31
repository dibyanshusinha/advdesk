/** Languages for speaking, listening and replies; names match the backend's language.js. */
// The intro and notice also exist as clips in AdvDesk's own voice, listed in CLIPS:
// record a clip again if its text changes.
export const LANGUAGES = [
  {
    id: "english",
    label: "English",
    recognition: "en-IN",
    intro: "Hi, I'm here to help. What happened?",
    // Shown and read before the person first speaks.
    notice: [
      "Speak, and your words appear here as text.",
      "To do that, your browser may send your voice to its maker, such as Google.",
    ],
  },
  {
    id: "hindi",
    label: "हिन्दी",
    // Also understands the English words people mix in.
    recognition: "hi-IN",
    intro: "नमस्ते, मैं आपकी मदद के लिए यहाँ हूँ। क्या हुआ, बताइए।",
    notice: [
      "आप बोलिए, आपकी बात यहाँ लिखी जाएगी।",
      "लिखने के लिए आपका ब्राउज़र आपकी आवाज़ अपनी कंपनी को भेज सकता है, जैसे गूगल।",
    ],
  },
];
/** Ready-made clips by the text they say. */
export const CLIPS = new Map(
  LANGUAGES.flatMap(({ id, intro, notice }) => [
    [intro, `greeting-${id}.wav`],
    [notice.join(" "), `notice-${id}.wav`],
  ]),
);
export const languageOf = (id) =>
  LANGUAGES.find((language) => language.id === id) || LANGUAGES[0];
export const defaultLanguage = () =>
  /^hi\b/i.test(navigator.language || "") ? "hindi" : "english";
