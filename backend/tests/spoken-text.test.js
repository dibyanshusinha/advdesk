/** What the voice models are given to read. */
import test from "node:test";
import assert from "node:assert/strict";
import {
  hindiNumber,
  spokenText,
} from "../../frontend/src/features/voice/spoken-text.js";

test("Hindi figures are written out as people say them", () => {
  assert.equal(hindiNumber(0), "शून्य");
  assert.equal(hindiNumber(99), "निन्यानवे");
  assert.equal(hindiNumber(279), "दो सौ उनासी");
  assert.equal(hindiNumber(1984), "उन्नीस सौ चौरासी");
  assert.equal(hindiNumber(2026), "दो हज़ार छब्बीस");
  assert.equal(hindiNumber(10000), "दस हज़ार");
  assert.equal(hindiNumber(250000), "दो लाख पचास हज़ार");
  assert.equal(
    spokenText("मुआवज़ा ₹10,000 या 2.5 लाख।"),
    "मुआवज़ा दस हज़ार रुपये या दो दशमलव पाँच लाख।",
  );
  assert.equal(spokenText("रु. ५०० दीजिए"), "पाँच सौ रुपये दीजिए");
  assert.equal(spokenText("₹2 लाख मिलेंगे"), "दो लाख रुपये मिलेंगे");
  assert.equal(spokenText("112 पर फ़ोन करें"), "एक एक दो पर फ़ोन करें");
  assert.equal(spokenText("50% दीजिए"), "पचास प्रतिशत दीजिए");
});

test("English words inside Hindi are given in Hindi script", () => {
  assert.equal(
    spokenText("FIR की copy और Payment का record रखिए।"),
    "एफ़ आई आर की कॉपी और पेमेंट का रिकॉर्ड रखिए।",
  );
});

test("English keeps its figures, with rupees after the amount", () => {
  assert.equal(
    spokenText("Ask for ₹10,000 or Rs. 2 lakh under section 106."),
    "Ask for 10,000 rupees or 2 lakh rupees under section 106.",
  );
  assert.equal(spokenText("FIR darj hui kya?"), "FIR darj hui kya?");
});
