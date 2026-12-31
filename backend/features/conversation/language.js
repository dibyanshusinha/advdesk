/** The languages a person can hold the interview in, and what the model is told. */
export const LANGUAGES = ["english", "hindi"];

const CHOICE = {
  english: "English",
  hindi:
    "Hindi. Use simple spoken Hinglish: easy everyday Hindi with the English words people normally say (पेमेंट, पुलिस, केस, प्रूफ़), never formal Hindi. Write all of it in Devanagari, including English words and short forms (एफ़आईआर, बेल, व्हाट्सऐप)",
};

/** Added after the reply policy when the person has picked a language. */
export const languageNote = (language) =>
  CHOICE[language]
    ? `\n\n## Language for this conversation\n\nThe person chose ${CHOICE[language]}. Reply in that language. A few words of the other language don't change that. If most of their latest message is in the other one, reply in that one instead.`
    : "";
