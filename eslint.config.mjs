import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

import noComments from "./eslint-rules/no-comments.mjs";
import noLoggerInterpolation from "./eslint-rules/no-logger-interpolation.mjs";

const PINO = String.raw`/^pino(?:$|[^\w\s])/`;
const REQUIRE_CALL =
  ":matches(CallExpression[callee.name='require'], CallExpression[callee.property.name='require'])";
const PINO_IMPORTS = [
  `:matches(ImportDeclaration, ExportAllDeclaration, ExportNamedDeclaration, ImportExpression)[source.value=${PINO}]`,
  `ImportExpression[source.quasis.0.value.cooked=${PINO}]`,
  `TSImportType Literal[value=${PINO}]`,
  `TSExternalModuleReference[expression.value=${PINO}]`,
  `${REQUIRE_CALL}[arguments.0.value=${PINO}]`,
  `${REQUIRE_CALL}[arguments.0.quasis.0.value.cooked=${PINO}]`,
];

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
    ignores: ["src/lib/logger.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...PINO_IMPORTS.map((selector) => ({
          selector,
          message:
            "Only src/lib/logger.ts may import pino. Import the logger or createLogger from @/lib/logger, which redact.",
        })),
      ],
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
    "src/lib/api/schema.d.ts",
  ]),
]);
