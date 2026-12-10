# Environment configuration

Copy `.env.example` to `.env` here. Real `.env` files are ignored by Git. Process variables override backend file settings. Only public `VITE_*` variables belong in browser code.

## Model

- **Claude (default).** `ADVDESK_MODEL_PROVIDER=anthropic`. The model defaults to `claude-opus-5-5`; set `ADVDESK_MODEL` to use another Claude model (for example `claude-sonnet-5-5` or `claude-haiku-5-5`). `ADVDESK_MODEL_EFFORT` sets reasoning effort (`low`, `medium`, `high`, `xhigh`, `max`; `medium` by default on current models). Credentials: run `ant auth login` once, or set `ANTHROPIC_API_KEY`. Keep the key line commented out when using `ant auth login`, because an empty key would take precedence.
- **Any other LLM.** `ADVDESK_MODEL_PROVIDER=openai-compatible`, plus `ADVDESK_OPENAI_BASE_URL` (the URL that ends before `/chat/completions`, for example `https://api.openai.com/v1` or `http://127.0.0.1:11434/v1` for Ollama), `ADVDESK_MODEL`, and `ADVDESK_OPENAI_API_KEY` if the endpoint needs one.

`ADVDESK_MODEL_CONTEXT_CHARS` (default 200000) caps how much recent conversation is sent per reply. Lower it for local models with small context windows.

## Storage

The existing `ADVDESK_INTAKE_DATABASE` and `ADVDESK_INTAKE_RETENTION_DAYS` settings control conversation persistence and expiry, so existing sessions remain readable. Expiry is measured from the last message.

The former `ADVDESK_OMNIROUTE_*` settings are no longer read. Vision, document extraction and legal research-pack settings have also been removed and are ignored.
