/** Choose the language to speak, listen and get replies in. */
import { useWorkspace } from "../app/workspace-context.jsx";
import { LANGUAGES } from "../features/voice/languages.js";
export function LanguagePicker({ id }) {
  const { state: s, actions: a } = useWorkspace();
  return (
    <div className="languages" id={id} role="group" aria-label="Language">
      {LANGUAGES.map(({ id: language, label }) => (
        <button
          key={language}
          type="button"
          lang={language === "hindi" ? "hi" : undefined}
          aria-pressed={s.preferences.language === language}
          onClick={() => a.preference("language", language)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
