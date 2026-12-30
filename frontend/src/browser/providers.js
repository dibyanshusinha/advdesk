/** Model providers the GitHub Pages build can call straight from a browser. */
export const PROVIDERS = {
  gemini: {
    name: "Google Gemini",
    model: "gemini-3.5-flash",
    origin: "https://generativelanguage.googleapis.com",
  },
  claude: {
    name: "Claude",
    model: "claude-opus-5-5",
    origin: "https://api.anthropic.com",
  },
};
