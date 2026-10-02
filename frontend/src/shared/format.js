export const human = (s) =>
  typeof s === "string"
    ? s
        .replaceAll("_", " ")
        .toLowerCase()
        .replace(/^./, (c) => c.toUpperCase())
    : "";

export const money = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(n || 0) / 100);

export const date = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Not yet set";

export const initials = (name) =>
  name
    ?.split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("") || "AD";

export const categories = [
  "Property & housing",
  "Employment",
  "Consumer",
  "Contracts & recovery",
  "Family",
  "Criminal",
  "Business & commercial",
  "Intellectual property",
  "Tax & regulatory",
  "Civil litigation",
  "Other",
  "I’m not sure",
];

export const categoryValues = [
  "property",
  "employment",
  "consumer",
  "contract",
  "family",
  "criminal",
  "business",
  "intellectual_property",
  "tax",
  "civil",
  "other",
  "unknown",
];

export const categoryName = (s) =>
  categories[categoryValues.indexOf(s)] || human(s);
