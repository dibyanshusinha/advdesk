/**
 * The link from a prepared matter to the advocate directory. It carries the kind of case,
 * the city and an anonymous summary, after "#", where browsers keep it from servers. The
 * rest of the matter never leaves this app. Missing details are asked for there.
 */
export function advocateLink(directory, matter) {
  const [, section = ""] =
    matter.match(
      /^ADVOCATE NEEDED[ \t]*\n([\s\S]*?)(?:\n[ \t]*\n|$(?![\s\S]))/m,
    ) || [];
  const read = (name) => {
    const [, value = ""] =
      section.match(new RegExp(`^[- ]*${name}:[ \\t]*(.*)$`, "im")) || [];
    return /^not known/i.test(value) ? "" : value.trim();
  };
  const details = new URLSearchParams({
    practice: read("Practice"),
    place: [read("City"), read("State")].filter(Boolean).join(", "),
    // Briefs written before the summary existed have only the one-line request.
    note: read("Summary") || read("Request"),
  });
  return `${directory}#case?${details}`;
}
