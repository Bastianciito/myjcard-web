import type { Linter } from "eslint";

export function commentsGate(
  projectConfig: readonly Linter.Config[],
): Linter.Config[];
