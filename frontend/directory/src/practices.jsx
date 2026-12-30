/** Each kind of case in a client's own words, with an icon drawn on a 24 by 24 grid. */
const PROBLEMS = {
  "Criminal defence": [
    "Police case, FIR or arrest",
    "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4",
  ],
  "Motor accident claims": [
    "Road accident",
    "M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2M7 14h.01M17 14h.01",
  ],
  "Domestic violence": [
    "Abuse at home",
    "M4 11l8-7 8 7v9H4zM12 10v4M12 17h.01",
  ],
  "Family and divorce": [
    "Divorce or child custody",
    "M8 9a3 3 0 100-6 3 3 0 000 6zM16 9a3 3 0 100-6 3 3 0 000 6zM3 20v-3a5 5 0 0110 0v3M13 13a5 5 0 018 4v3",
  ],
  "Property and civil": [
    "Land or property dispute",
    "M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3",
  ],
  "Rent and tenancy": [
    "Landlord or tenant trouble",
    "M8 15a4 4 0 100-8 4 4 0 000 8zM12 11h9M18 11v4M8 11h.01",
  ],
  "Cheque bounce and recovery": [
    "Money owed or bounced cheque",
    "M3 6h18v12H3zM6 14h6M6 10h3M15 14l3-4",
  ],
  "Consumer complaint": [
    "Bad product or service",
    "M3 4h3l2 11h10l2-8H7M9 20h.01M17 20h.01",
  ],
  "Job and labour": [
    "Job or salary problem",
    "M3 8h18v12H3zM9 8V5h6v3M3 13h18",
  ],
  "Cyber crime": [
    "Online fraud or harassment",
    "M4 5h16v11H4zM2 20h20M12 8v3M12 13h.01",
  ],
  Tax: ["Tax notice", "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"],
  "Company and commercial": [
    "Business or contract",
    "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h4",
  ],
  "Government and writ matters": [
    "Case against the government",
    "M3 9l9-5 9 5zM5 9v9M10 9v9M14 9v9M19 9v9M3 20h18",
  ],
};

export const problem = (practice) => PROBLEMS[practice]?.[0] || practice;

export const Icon = ({ path }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);
export const PracticeIcon = ({ practice }) => (
  <Icon path={PROBLEMS[practice]?.[1] || "M4 12h16"} />
);
export const PIN =
  "M12 21c-4-5-6-8-6-11a6 6 0 1112 0c0 3-2 6-6 11zM12 12a2 2 0 100-4 2 2 0 000 4z";
export const TICK = "M12 21a9 9 0 100-18 9 9 0 000 18zM8 12l3 3 5-6";
