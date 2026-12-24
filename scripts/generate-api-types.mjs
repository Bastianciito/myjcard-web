import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

import { generateApiTypes } from "./api-types/document.mjs";

const CONTRACT = "openapi/openapi.json";
const TYPES = "src/lib/api/schema.d.ts";

function run() {
  const { values } = parseArgs({ options: { check: { type: "boolean" } } });
  const types = generateApiTypes(readFileSync(CONTRACT, "utf8"));
  if (!values.check) {
    writeFileSync(TYPES, types);
  } else if (!readFileSync(TYPES).equals(Buffer.from(types))) {
    throw new Error(`${TYPES} is stale: run pnpm gen:api`);
  }
}

try {
  run();
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
