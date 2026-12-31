/**
 * Lay out the plain-text matter brief: a fixed heading starts a section, "- " starts
 * a list item, and gaps the person still has to fill are highlighted.
 */
import {
  GAP,
  isHeading,
} from "../../../backend/features/conversation/matter-language.js";

/** [{ heading, blocks: [{ list, lines }] }], keeping every line of the text. */
export function matterSections(text) {
  const sections = [];
  let block;
  for (const line of text.split("\n").map((value) => value.trim())) {
    if (isHeading(line)) {
      sections.push({ heading: line, blocks: [] });
      block = null;
    } else if (!line) block = null;
    else {
      if (!sections.length) sections.push({ heading: "", blocks: [] });
      const list = line.startsWith("- ");
      if (block?.list !== list) {
        block = { list, lines: [] };
        sections.at(-1).blocks.push(block);
      }
      block.lines.push(list ? line.slice(2) : line);
    }
  }
  return sections;
}

const Line = ({ text }) =>
  text
    .split(GAP)
    .map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));

export const MatterDocument = ({ text, lang }) => (
  <div className="matter-document" lang={lang}>
    {matterSections(text).map(({ heading, blocks }, i) => (
      <section key={i}>
        {heading && <h3>{heading}</h3>}
        {blocks.map(({ list, lines }, j) =>
          list ? (
            <ul key={j}>
              {lines.map((line, k) => (
                <li key={k}>
                  <Line text={line} />
                </li>
              ))}
            </ul>
          ) : (
            lines.map((line, k) => (
              <p key={`${j}-${k}`}>
                <Line text={line} />
              </p>
            ))
          ),
        )}
      </section>
    ))}
  </div>
);
