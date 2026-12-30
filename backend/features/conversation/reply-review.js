/**
 * Read a model answer the way reply-prompt.md asks for it (private case notes, then
 * the reply) and check the reply against the interview rules that can be checked
 * mechanically. Shared with the browser-only build: no Node APIs here.
 */
const LISTENING_WORDS = 90;
const ADVICE_WORDS = 260;
const STOCK_OPENING =
  /^(i (completely |fully |totally )?understand\b|i see[.,!]|i hear you|i'?m sorry to hear|(that|this)( is|'s) (a |such a )?(huge |great |big )?relief|(that|this)( is|'s) a (critical|serious|difficult|stressful) situation|thank(s| you) for (sharing|telling|letting|clarifying|confirming))/i;

/** Separate the notes from the reply. Models that skip the format still work. */
export function splitReply(content) {
  const open = content.search(/<reply>/i);
  const notes = content.match(/<notes>([\s\S]*?)(<\/notes>|<reply>|$)/i)?.[1];
  const reply = (
    open >= 0
      ? content.slice(open + "<reply>".length)
      : content.replace(/<notes>[\s\S]*?(<\/notes>|$)/i, "")
  )
    .replace(/<\/reply>[\s\S]*$/i, "")
    .trim();
  if (!reply)
    throw Object.assign(new Error("The model returned no reply"), {
      code: "MODEL_EMPTY_RESPONSE",
    });
  const stage = notes?.match(/stage:\W*(listening|advising)/i)?.[1];
  return { reply, stage: stage?.toLowerCase() };
}

/** Instructions for fixing a draft, or an empty list when it is fine. */
export function reviewDraft({ reply, stage }) {
  const problems = [];
  const words = reply.split(/\s+/).length;
  // Questions quoted as examples, such as what the police may ask, do not count.
  const questions = reply.replace(/["“][^"”]*["”]/g, "").match(/\?/g) || [];
  if (STOCK_OPENING.test(reply.replaceAll("’", "'")))
    problems.push(
      "It opens with a stock phrase. Start with what their last answer means for their position, or go straight to the question.",
    );
  if (questions.length > 1)
    problems.push(
      "It asks more than one question. Keep only the one that matters most now.",
    );
  if (/\*\*|^#{1,6} /m.test(reply))
    problems.push("It uses markdown bold or headings. Use plain text.");
  if (stage === "listening" && words > LISTENING_WORDS)
    problems.push(
      "It is too long for the interview. Use at most four short sentences: the one point that matters, then the question.",
    );
  else if (words > ADVICE_WORDS)
    problems.push(
      "It is too long. Give the recommendation and the first steps, and leave the rest for later.",
    );
  return problems;
}
