/**
 * What an advocate's profile holds. Published fields stay within the Bar Council of
 * India's schedule for advocates' websites (Rule 36 proviso, 2008): name, contact,
 * enrolment, bar association, qualifications and areas of practice. Do not add ratings,
 * labels such as "renowned", or anything else to the published set without legal advice.
 */
import { z } from "zod";
import { HIDDEN } from "../../../frontend/src/shared/mask.js";
import { findPlace } from "./places.js";

export const PRACTICES = [
  "Criminal defence",
  "Motor accident claims",
  "Domestic violence",
  "Family and divorce",
  "Property and civil",
  "Rent and tenancy",
  "Cheque bounce and recovery",
  "Consumer complaint",
  "Job and labour",
  "Cyber crime",
  "Tax",
  "Company and commercial",
  "Government and writ matters",
];

export const COUNCILS = [
  "Andhra Pradesh",
  "Assam, Nagaland, Mizoram, Arunachal Pradesh and Sikkim",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Gujarat",
  "Himachal Pradesh",
  "Jammu and Kashmir and Ladakh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra and Goa",
  "Manipur",
  "Meghalaya",
  "Odisha",
  "Punjab and Haryana",
  "Rajasthan",
  "Tamil Nadu and Puducherry",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

// Limits keep "handles this kind of case" meaningful: nobody gains turns by ticking all.
export const MAX_PRACTICES = 4;
export const MAX_CITIES = 3;

/** Required text on one line. */
export const line = (label, max) =>
  z
    .string({ error: `${label} is needed.` })
    .transform((value) => value.replace(/[\s\p{Cc}\p{Cf}]+/gu, " ").trim())
    .pipe(
      z
        .string()
        .min(1, `${label} is needed.`)
        .max(max, `${label} can be at most ${max} characters.`),
    );
const chosen = (label, max, allowed) =>
  z
    .array(z.string().refine(allowed, `Choose ${label} from the list.`), {
      error: `Choose ${label}.`,
    })
    .min(1, `Choose at least one of ${label}.`)
    .max(max, `Choose at most ${max} of ${label}.`)
    .refine(
      (values) => new Set(values).size === values.length,
      `Choose each of ${label} once.`,
    );

export const phoneNumber = (label) =>
  line(label, 20).refine(
    (value) =>
      /^\+?[\d ()-]+$/.test(value) &&
      /^\d{10,13}$/.test(value.replace(/\D/g, "")),
    "Enter the phone number with 10 to 13 digits.",
  );

export const profileSchema = z.strictObject({
  name: line("Your name", 100),
  phone: phoneNumber("Office phone"),
  email: z.email("Enter the office email in full.").max(254),
  address: line("Office address", 300),
  enrolmentNumber: line("Enrolment number", 40).refine(
    (value) => /^[A-Za-z0-9 ./()-]+$/.test(value) && /\d/.test(value),
    "Enter the enrolment number as it appears on your certificate.",
  ),
  enrolmentDate: z.iso
    .date("Enter the date of enrolment.")
    .refine(
      (value) =>
        value >= "1940-01-01" && value <= new Date().toISOString().slice(0, 10),
      "The date of enrolment cannot be in the future.",
    ),
  council: z.enum(COUNCILS, "Choose your State Bar Council."),
  barAssociation: line("Bar association", 150),
  qualifications: line("Qualifications", 200),
  practices: chosen("the practice areas", MAX_PRACTICES, (value) =>
    PRACTICES.includes(value),
  ),
  cities: chosen("the cities", MAX_CITIES, (value) => !!findPlace(value)),
});

// Everything a reviewer checks, plus all free text, so an approved profile cannot be
// rewritten into an advertisement. The rest can change without a new review.
const REVIEWED = [
  "name",
  "address",
  "enrolmentNumber",
  "enrolmentDate",
  "council",
  "barAssociation",
  "qualifications",
];
export const needsReview = (before, after) =>
  REVIEWED.some((field) => before[field] !== after[field]);

/** The same enrolment typed as "JH/12/2009" or "jh 12-2009" compares equal. */
export const enrolmentKey = ({ council, enrolmentNumber }) =>
  `${council}:${enrolmentNumber.toUpperCase().replace(/[^A-Z0-9]+/g, "/")}`;

/** How to reach an advocate: shown only to a client connected with them. */
export const contactDetails = ({ phone, email, address }) => ({
  phone,
  email,
  address,
});
/** First letters of the first and last name: "Adv. Ravi Kumar Sharma" is "R. S.". */
export function initials(name) {
  const words = name
    .replace(/^(adv|advocate|mr|mrs|ms|dr|shri|smt)\b\.?\s*/i, "")
    .split(/[\s.]+/)
    .filter(Boolean);
  const ends = words.length > 1 ? [words[0], words.at(-1)] : words;
  return ends.map((word) => `${[...word][0].toUpperCase()}.`).join(" ");
}
/**
 * What a client sees before they are connected. The initials let them recognise someone
 * who may be on the other side; nothing else says who the advocate is.
 */
export const anonymousProfile = ({ name, qualifications, practices }) => ({
  initials: initials(name),
  qualifications,
  practices,
});
/** Who the advocate is: for the administrator and for clients connected with them. */
export const publicProfile = (profile) => ({
  name: profile.name,
  initials: initials(profile.name),
  enrolmentNumber: profile.enrolmentNumber,
  enrolmentDate: profile.enrolmentDate,
  council: profile.council,
  barAssociation: profile.barAssociation,
  qualifications: profile.qualifications,
  practices: profile.practices,
});

/** Takes an advocate's own name and enrolment number out of what they wrote. */
export function hideIdentity(text, { name, enrolmentNumber }) {
  const words = name
    .split(/[^\p{L}\p{M}]+/u)
    .filter(
      (word) => word.length > 2 && !/^(adv|advocate|mrs|shri|smt)$/i.test(word),
    );
  const parts = [enrolmentNumber, ...words].map((part) => RegExp.escape(part));
  const own = new RegExp(
    `(?<![\\p{L}\\p{N}])(${parts.join("|")})(?![\\p{L}\\p{N}])`,
    "giu",
  );
  return text.replace(own, HIDDEN);
}

/** Whole years since a date such as "2009-08-14". */
export function yearsSince(date, now) {
  const today = new Date(now).toISOString().slice(0, 10);
  const years = Number(today.slice(0, 4)) - Number(date.slice(0, 4));
  return today.slice(5) < date.slice(5) ? years - 1 : years;
}
