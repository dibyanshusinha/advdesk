export const templates = [
  [
    "Advice and document review",
    "Prepare information",
    "Professional review",
    "Discuss next action",
  ],
  [
    "Notices and responses",
    "Review correspondence",
    "Agree scope",
    "Prepare response",
    "Record delivery",
  ],
  [
    "Negotiation and settlement",
    "Review positions",
    "Agree negotiation plan",
    "Record discussions",
    "Review agreement",
  ],
  [
    "Complaints and applications",
    "Review information",
    "Confirm forum and requirements",
    "Prepare application",
    "Track response",
  ],
  [
    "Litigation and ongoing proceedings",
    "Review existing record",
    "Confirm dates",
    "Prepare next action",
    "Record proceeding",
  ],
  [
    "Contracts and transactional work",
    "Agree objectives",
    "Review or draft",
    "Resolve comments",
    "Record execution",
  ],
  [
    "General/custom matters",
    "Prepare information",
    "Agree professional plan",
    "Complete next action",
  ],
].map((t, i) => ({
  id: String(i),
  name: t[0],
  milestones: t.slice(1).map((title) => ({
    title,
    status: "TODO",
  })),
}));
