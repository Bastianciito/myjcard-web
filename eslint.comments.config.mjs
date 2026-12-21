import { defineConfig } from "eslint/config";

import projectConfig from "./eslint.config.mjs";

const DROPPED_KEYS = new Set(["rules", "linterOptions"]);

function withoutRules(config) {
  return Object.fromEntries(
    Object.entries(config).filter(([key]) => !DROPPED_KEYS.has(key)),
  );
}

export default defineConfig([
  ...projectConfig.map(withoutRules),
  {
    rules: { "local/no-comments": "error" },
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: "off",
      reportUnusedInlineConfigs: "off",
    },
  },
]);
