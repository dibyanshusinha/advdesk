/** The languages a person can hold the interview in, and what the model is told. */
export const LANGUAGES = ["english", "hindi", "hinglish"];

const CHOICE = {
  english: "English",
  hindi:
    "Hindi, written in Devanagari, including English words and short forms (एफ़आईआर, बेल, व्हाट्सऐप)",
  hinglish:
    "Hinglish: everyday spoken Hindi mixed with common English words, written in English letters",
};

/** Added after the reply policy when the person has picked a language. */
export const languageNote = (language) =>
  CHOICE[language]
    ? `\n\n## Language for this conversation\n\nThe person chose ${CHOICE[language]}. Write the reply in it. If their latest message is clearly in another language, follow that message instead.`
    : "";
