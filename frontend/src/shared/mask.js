/**
 * Hide ways to get in touch in what clients and advocates write to each other before the
 * client chooses: phone numbers, email and UPI addresses, web links and vehicle numbers.
 * The server applies it; the page shows the client the result first. It cannot recognise
 * names, so the forms ask for those to be left out.
 */
export const HIDDEN = "[hidden]";
const PATTERNS = [
  /\b(?:https?:\/\/|www\.)\S+/gi,
  /[^\s@,;:()]+@[^\s@,;:()]+/g,
  // Ten or more digits, however they are spaced. Dates and amounts are shorter.
  /\+?\d(?:[ ().-]{0,2}\d){9,}/g,
  /\b[A-Z]{2}[ -]?\d{1,2}[ -]?[A-Z]{1,3}[ -]?\d{4}\b/gi,
];
export const maskContact = (text) =>
  PATTERNS.reduce((masked, pattern) => masked.replace(pattern, HIDDEN), text);
