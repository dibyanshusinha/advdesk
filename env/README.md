# Environment configuration

Copy `.env.example` to `.env` here. Real `.env` files are ignored by Git. Process variables override backend file settings. Only public `VITE_*` variables belong in browser code.

Set `ADVDESK_OMNIROUTE_MODEL` to an available gateway model/combo ID. The default endpoint is `http://127.0.0.1:20128/v1`; configure `ADVDESK_OMNIROUTE_API_KEY` if your gateway requires it. Upstream credentials belong in OmniRoute.

This version is text/voice conversation only. Vision, document extraction and legal research-pack settings have been removed from the template and are ignored by the app. Existing local environment files are left untouched.

The existing `ADVDESK_INTAKE_DATABASE` and `ADVDESK_INTAKE_RETENTION_DAYS` settings continue to control conversation persistence/expiry so existing sessions remain readable.
