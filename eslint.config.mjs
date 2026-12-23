import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

import noComments from "./eslint-rules/no-comments.mjs";
import noLoggerInterpolation from "./eslint-rules/no-logger-interpolation.mjs";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    plugins: {
      local: {
        rules: {
          "no-comments": noComments,
          "no-logger-interpolation": noLoggerInterpolation,
        },
      },
    },
    rules: {
      "local/no-comments": "error",
      "local/no-logger-interpolation": "error",
    },
  },
  {
    linterOptions: { reportUnusedDisableDirectives: "error" },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
  ]),
]);
