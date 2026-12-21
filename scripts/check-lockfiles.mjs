import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

const PNPM_LOCKFILE = "pnpm-lock.yaml";
const FOREIGN_LOCKFILES = [
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
];

const root = resolve(process.argv[2] ?? ".");
const problems = [
  ...FOREIGN_LOCKFILES.filter((name) => existsSync(join(root, name))).map(
    (name) => `${name} found: pnpm is the only package manager, remove it`,
  ),
  ...(existsSync(join(root, PNPM_LOCKFILE))
    ? []
    : [`${PNPM_LOCKFILE} is missing`]),
];

for (const problem of problems) {
  process.stderr.write(`${problem}\n`);
}
process.exitCode = problems.length === 0 ? 0 : 1;
