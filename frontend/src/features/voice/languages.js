/** Languages for speaking, listening and replies; names match the backend's language.js. */
// `clip` is the intro in AdvDesk's own voice: record it again if either changes.
export const LANGUAGES = [
  {
    id: "english",
    label: "English",
    recognition: "en-IN",
    clip: "greeting-english.wav",
    intro: "Hi, I'm here to help. What happened?",
  },
  {
    id: "hindi",
    label: "हिन्दी",
    recognition: "hi-IN",
    clip: "greeting-hindi.wav",
    intro: "नमस्ते, मैं आपकी मदद के लिए यहाँ हूँ। क्या हुआ, बताइए।",
  },
  {
    id: "hinglish",
    label: "Hinglish",
    // Hindi recognition also understands the English words people mix in.
    recognition: "hi-IN",
    clip: "greeting-hinglish.wav",
    intro: "Namaste, main aapki help ke liye yahan hoon. Kya hua, bataiye.",
  },
];
export const languageOf = (id) =>
  LANGUAGES.find((language) => language.id === id) || LANGUAGES[0];
export const defaultLanguage = () =>
  /^hi\b/i.test(navigator.language || "") ? "hindi" : "english";
