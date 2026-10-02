import { r } from "./router.js";
import { templates } from "./templates.js";

const questions = {
  universal: [
    "What outcome would help you?",
    "Who is involved, and how are they connected?",
    "Where did the important events take place?",
    "Are there any notices or upcoming dates?",
    "What steps have already been taken?",
    "What evidence is available or missing?",
  ],
  property: [
    "What is your relationship to the property?",
    "Is there an agreement or notice, and what does it say?",
  ],
  employment: [
    "What was your role and employment arrangement?",
    "What relevant communications or employment terms do you have?",
  ],
  consumer: [
    "What product or service was purchased, and when?",
    "What response has the seller provided?",
  ],
  family: [
    "Who is involved and are there immediate safety or care concerns?",
    "Are there existing agreements or court orders?",
  ],
  criminal: [
    "Is there a complaint, FIR, summons, or custody concern?",
    "Which authority or court is involved, if known?",
  ],
  business: [
    "What agreement or transaction is involved?",
    "What obligation is disputed and what is outstanding?",
  ],
  contract: [
    "What agreement or transaction is involved?",
    "Which obligations or payments are disputed?",
  ],
  tax: ["Which authority, period, or notice is involved?"],
  intellectual: [
    "What work, mark, invention, or confidential information is involved?",
  ],
  civil: ["Is there an existing proceeding or order?"],
};
r.get("/templates", (_req, res) =>
  res.json({
    templates,
  }),
);
r.get("/intake/questions", (req, res) => {
  const cats = String(req.query.categories || "").toLowerCase();
  res.json({
    questions: [
      ...questions.universal,
      ...Object.keys(questions)
        .filter((k) => k !== "universal" && cats.includes(k))
        .flatMap((k) => questions[k]),
    ].map((text, i) => ({
      id: `question-${i}`,
      text,
      optional: true,
    })),
    notice:
      "Dates and urgency need professional review. You can skip unknown answers.",
  });
});
