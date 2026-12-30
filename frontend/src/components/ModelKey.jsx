/** Enter, change or remove the person's own model key (GitHub Pages build only). */
import { useState } from "react";
import { useWorkspace } from "../app/workspace-context.jsx";
import {
  forgetModelKey,
  modelKey,
  PROVIDERS,
  saveModelKey,
} from "../browser/model-key.js";
import { Dialog } from "./Dialog.jsx";

export function ModelKeyCard() {
  const { actions: a } = useWorkspace();
  const saved = modelKey();
  return (
    <button
      className="home-card"
      id="model-key-card"
      onClick={() => a.setDialog("model-key")}
    >
      <span>
        <strong>{saved ? "Model key" : "Add your model key"}</strong>
        <small>
          {saved
            ? `${PROVIDERS[saved.provider].name} · ${saved.model}`
            : "Needed for replies. It stays in this browser."}
        </small>
      </span>
      <span aria-hidden="true">→</span>
    </button>
  );
}

export function ModelKeyDialog() {
  const { state: s, actions: a } = useWorkspace();
  const saved = modelKey();
  const [provider, setProvider] = useState(saved?.provider || "gemini");
  const [model, setModel] = useState(saved?.model || PROVIDERS.gemini.model);
  const [key, setKey] = useState("");
  const [remember, setRemember] = useState(saved?.remember ?? true);
  // A saved key is never shown again; leaving the field empty keeps it.
  const keep = saved?.provider === provider;
  return (
    <Dialog
      id="model-key"
      aria-labelledby="model-key-title"
      open={s.dialog === "model-key"}
      onDismiss={() => a.setDialog(null)}
    >
      <h2 id="model-key-title">Your model key</h2>
      <p>
        The key stays in this browser and is sent only to{" "}
        {PROVIDERS[provider].name}. Use a separate key for this page, with a
        spending limit, so you can delete it at any time.{" "}
        <a
          href={PROVIDERS[provider].keyUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Get a key
        </a>
      </p>
      <form
        className="model-key-form"
        onSubmit={(event) => {
          event.preventDefault();
          saveModelKey({
            provider,
            model: model.trim(),
            key: key.trim() || saved.key,
            remember,
          });
          a.setDialog(null);
          if (s.retry) a.respond();
        }}
      >
        <label htmlFor="model-key-provider">Provider</label>
        <select
          id="model-key-provider"
          value={provider}
          onChange={(event) => {
            setProvider(event.target.value);
            setModel(PROVIDERS[event.target.value].model);
          }}
        >
          {Object.entries(PROVIDERS).map(([id, { name }]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <label htmlFor="model-key-model">Model</label>
        <input
          id="model-key-model"
          value={model}
          required
          pattern=".*\S.*"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck="false"
          onChange={(event) => setModel(event.target.value)}
        />
        <label htmlFor="model-key-value">API key</label>
        <input
          id="model-key-value"
          type="password"
          value={key}
          required={!keep}
          pattern="\s*\S{8,}\s*"
          title="Paste the whole key"
          autoComplete="off"
          placeholder={keep ? "Saved. Leave empty to keep it" : "Paste it here"}
          onChange={(event) => setKey(event.target.value)}
        />
        <label className="model-key-remember">
          <input
            type="checkbox"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          Remember on this device
        </label>
        <div className="actions">
          <button className="btn primary">Save key</button>
          {saved && (
            <button
              className="btn"
              type="button"
              onClick={() => {
                forgetModelKey();
                a.setDialog(null);
              }}
            >
              Remove key
            </button>
          )}
          <button
            className="btn"
            type="button"
            onClick={() => a.setDialog(null)}
          >
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
