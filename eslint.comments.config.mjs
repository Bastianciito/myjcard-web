import { defineConfig } from "eslint/config";

import { commentsGate } from "./eslint-rules/comments-gate.mjs";
import projectConfig from "./eslint.config.mjs";

export default defineConfig(commentsGate(projectConfig));
