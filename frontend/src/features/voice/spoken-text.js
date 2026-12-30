/** Prepare a reply for the voice models, which do not read figures and signs reliably. */
const UPTO_99 =
  "शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरेपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरेसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे".split(
    " ",
  );
const UNITS = [
  [10000000, "करोड़"],
  [100000, "लाख"],
  [1000, "हज़ार"],
  [100, "सौ"],
];

const digitByDigit = (digits) =>
  [...digits].map((digit) => UPTO_99[digit]).join(" ");

export function hindiNumber(value) {
  const words = [];
  let rest = value;
  // Said in hundreds, like the year 1984.
  if (value >= 1100 && value < 2000) {
    words.push(hindiNumber(Math.floor(value / 100)), "सौ");
    rest = value % 100;
  }
  for (const [size, name] of UNITS)
    if (rest >= size) {
      words.push(hindiNumber(Math.floor(rest / size)), name);
      rest %= size;
    }
  if (rest || !words.length) words.push(UPTO_99[rest]);
  return words.join(" ");
}

function hindiFigure(figure) {
  const [whole, decimals] = figure.replaceAll(",", "").split(".");
  // Phone and case numbers, codes with a leading zero, and the emergency number.
  const words =
    whole.length > 8 || /^0\d/.test(whole) || whole === "112"
      ? digitByDigit(whole)
      : hindiNumber(Number(whole));
  return decimals ? `${words} दशमलव ${digitByDigit(decimals)}` : words;
}

const FIGURE = String.raw`\d+(?:,\d+)*(?:\.\d+)?`;
const MONEY = new RegExp(String.raw`(?:₹|\bRs\.?|रु\.?)\s*(${FIGURE})`, "gi");
// "₹2 lakh" is said "2 lakh rupees".
const AMOUNT = new RegExp(
  String.raw`(?:₹|\bRs\.?|रु\.?)\s*(${FIGURE})\s*(lakhs?|crores?|लाख|करोड़|हज़ार|हजार)`,
  "gi",
);

export function spokenText(text) {
  const hindi = /[\u0900-\u097f]/.test(text);
  const rupees = hindi ? "रुपये" : "rupees";
  const plain = text
    .replace(/[०-९]/g, (digit) => digit.charCodeAt(0) - 0x966)
    .replace(AMOUNT, `$1 $2 ${rupees}`)
    .replace(MONEY, `$1 ${rupees}`);
  return hindi
    ? plain
        .replaceAll("%", " प्रतिशत")
        .replace(new RegExp(FIGURE, "g"), hindiFigure)
    : plain;
}
