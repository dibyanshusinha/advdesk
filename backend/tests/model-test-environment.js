// Tests inject mock transports and never consume inference quota.
process.env.ADVDESK_MODEL_PROVIDER = "anthropic";
process.env.ADVDESK_MODEL = "claude-opus-5-5";
process.env.ANTHROPIC_API_KEY = "test-key-not-used";
delete process.env.ANTHROPIC_AUTH_TOKEN;
