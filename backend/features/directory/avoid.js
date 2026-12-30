/**
 * Advocates a client names who must never get their request, such as their present one or
 * the other side's. Clients see advocates only by their initials, so a match is not reported:
 * the request is held back and ends like one that nobody answered. The form says so.
 */
import { z } from "zod";

const MAX_NAMES = 10;
export const avoidSchema = z
  .string()
  .max(500, "Shorten the list of advocates.")
  .transform((text) =>
    text
      .split(/[\n,;]+/)
      .map((name) => name.trim())
      .filter((name) => wordsOf(name).length),
  )
  .refine(
    (names) => names.length <= MAX_NAMES,
    `Name at most ${MAX_NAMES} advocates.`,
  )
  .default([]);

const TITLES = /^(adv|advocate|mr|mrs|ms|dr|shri|smt)$/;
const wordsOf = (name) =>
  name
    .normalize("NFKC")
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((word) => word && !TITLES.test(word));
// "R. Kumar" is Ravi Kumar as far as anyone can tell.
const sameWord = (a, b) =>
  a === b || ((a.length === 1 || b.length === 1) && a[0] === b[0]);
const within = (some, all) =>
  some.every((word) => all.some((other) => sameWord(word, other)));

/** Whether a name or enrolment number on the list is this advocate; in doubt, it is. */
export function isAvoided(list, { name, enrolmentNumber }) {
  const own = wordsOf(name);
  const number = wordsOf(enrolmentNumber).join("/");
  return list.some((entry) => {
    const words = wordsOf(entry);
    return (
      words.join("/") === number || within(words, own) || within(own, words)
    );
  });
}
