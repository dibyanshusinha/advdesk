import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";

export default [
  {
    ignores: [
      "frontend/dist/**",
      "frontend/dist-pages/**",
      "frontend/dist-directory/**",
      "node_modules/**",
      "frontend/public/voice/tokenizer.js",
    ],
  },
  {
    files: [
      "frontend/src/**/*.{js,jsx}",
      "frontend/directory/src/**/*.{js,jsx}",
    ],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...js.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      "no-unused-vars": [
        "error",
        { varsIgnorePattern: "^[A-Z_]", argsIgnorePattern: "^_" },
      ],
    },
  },
  {
    // Runs in a classic worker beside the page, so it is not bundled.
    files: ["frontend/public/voice/worker.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "script",
      globals: globals.worker,
    },
    rules: js.configs.recommended.rules,
  },
  {
    files: [
      "backend/**/*.{js,mjs}",
      "db/**/*.js",
      "frontend/directory/vite.config.js",
      "frontend/scripts/**/*.mjs",
      "frontend/tests/**/*.mjs",
      "*.js",
    ],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      // Browser tests pass callbacks into the page, so browser globals are allowed there.
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      ...js.configs.recommended.rules,
      "no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
    },
  },
];
