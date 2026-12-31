import {
  englishLabels,
  hindiLabels,
} from "../../../backend/features/conversation/matter-language.js";

/**
 * The link from a prepared matter to the advocate directory. It carries the kind of case,
 * the city and an anonymous summary and the advocates already in the case, after "#", where browsers keep it from servers. The
 * rest of the matter never leaves this app. Missing details are asked for there.
 */
export function advocateLink(directory, matter) {
  return `${directory}#case?${new URLSearchParams(advocateNeeded(matter))}`;
}

/**
 * A first version for an advocate the client does not fully trust yet: only the anonymous
 * summary, which leaves out names and whatever could be used against the client. Empty
 * for a matter that has no summary.
 */
export function shortMatter(matter, language = "english") {
  const { practice, place, note } = advocateNeeded(englishLabels(matter));
  if (!note) return "";
  const kind = [practice, place].filter(Boolean).join(", ");
  const hindi = language === "hindi";
  const rest = hindi
    ? "यह पहला छोटा रूप है। नाम, पूरी बातें, कागज़ और फ़ोटो क्लाइंट सीधे देंगे।"
    : "This is a short first version. The client will share names, full facts, papers and photos directly.";
  const text = `MATTER\n${kind || "Not known"}\n\nSUMMARY\n${note}\n\nNOT INCLUDED YET\n${rest}`;
  return hindi ? hindiLabels(text) : text;
}

function advocateNeeded(matter) {
  const [, section = ""] =
    matter.match(
      /^ADVOCATE NEEDED[ \t]*\n([\s\S]*?)(?:\n[ \t]*\n|$(?![\s\S]))/m,
    ) || [];
  const read = (name) => {
    const [, value = ""] =
      section.match(new RegExp(`^[- ]*${name}:[ \\t]*(.*)$`, "im")) || [];
    return /^not known/i.test(value) ? "" : value.trim();
  };
  return {
    practice: read("Practice"),
    place: [read("City"), read("State")].filter(Boolean).join(", "),
    // Briefs written before the summary existed have only the one-line request.
    note: read("Summary") || read("Request"),
    // Who must not get the request; the client checks it before it is used.
    avoid: read("Advocates in the case"),
  };
}
