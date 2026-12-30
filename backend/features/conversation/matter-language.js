/**
 * The matter's fixed headings and labels in English and Hindi. The app swaps them itself,
 * so they are always exact and either version can be read back. No Node APIs here.
 */
const HEADINGS = {
  MATTER: "मामला",
  CLIENT: "क्लाइंट",
  SUMMARY: "संक्षेप में",
  URGENT: "तुरंत ज़रूरी",
  PEOPLE: "कौन-कौन शामिल है",
  "WHAT HAPPENED": "क्या हुआ",
  "WHERE IT STANDS": "अभी स्थिति क्या है",
  EVIDENCE: "सबूत",
  "LOSS AND INJURY": "नुकसान और चोट",
  "WHAT THE CLIENT WANTS": "क्लाइंट क्या चाहते हैं",
  "POINTS FOR THE ADVOCATE": "वकील के लिए ध्यान देने की बातें",
  "ADVOCATE NEEDED": "कैसा वकील चाहिए",
  "STILL TO CONFIRM": "अभी पूछना बाकी है",
  "NOT INCLUDED YET": "अभी शामिल नहीं है",
};
// Labels at the start of a line; the first six are read back by the app.
const LABELS = {
  Practice: "केस का प्रकार",
  City: "शहर",
  State: "राज्य",
  Request: "अनुरोध",
  Summary: "सारांश",
  "Advocates in the case": "केस में शामिल वकील",
  Name: "नाम",
  Phone: "फ़ोन",
  Address: "पता",
};
const GAPS = { "To be filled in": "भरना बाकी है", "Not known": "पता नहीं" };

const swapped = (words) =>
  Object.fromEntries(Object.entries(words).map(([a, b]) => [b, a]));
function convert(text, headings, labels, gaps) {
  const gap = new RegExp(Object.keys(gaps).join("|"), "g");
  return text
    .split("\n")
    .map((line) => {
      const heading = line.trim();
      if (Object.hasOwn(headings, heading)) return headings[heading];
      const [, start, label, rest] = line.match(/^([- ]*)([^:]+)(:.*)$/) || [];
      return (
        label && Object.hasOwn(labels, label.trim())
          ? start + labels[label.trim()] + rest
          : line
      ).replace(gap, (found) => gaps[found]);
    })
    .join("\n");
}
/** Put the fixed words of a matter into Hindi, or back into English. */
export const hindiLabels = (text) => convert(text, HEADINGS, LABELS, GAPS);
export const englishLabels = (text) =>
  convert(text, swapped(HEADINGS), swapped(LABELS), swapped(GAPS));

const HINDI_HEADINGS = new Set(Object.values(HEADINGS));
export const isHeading = (line) =>
  /^[A-Z][A-Z '&/-]{2,}$/.test(line) || HINDI_HEADINGS.has(line);
/** Splits a line so that every second part is a gap still to be filled. */
export const GAP = new RegExp(
  `(${[...Object.keys(GAPS), ...Object.values(GAPS)].join("|")})`,
);

const figures = (text) =>
  text
    .replace(/[०-९]/g, (digit) => digit.charCodeAt(0) - 0x966)
    .replace(/(\d),(?=\d)/g, "$1")
    .match(/\d+/g) || [];
/** Dates, amounts and numbers of `source` that are not in `translation`. */
export function missingFigures(source, translation) {
  const present = new Set(figures(translation));
  return [...new Set(figures(source))].filter((figure) => !present.has(figure));
}
