import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import packageJson from "../../../package.json" with { type: "json" };

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

function repoFile(path: string): string {
  return readFileSync(join(repoRoot, path), "utf8");
}

function repositoryFiles(): string[] {
  return execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard"],
    {
      cwd: repoRoot,
      encoding: "utf8",
    },
  )
    .split("\n")
    .filter(Boolean)
    .filter((path) => {
      try {
        readFileSync(join(repoRoot, path));
        return true;
      } catch {
        return false;
      }
    });
}

function sourceFiles(directory: string): string[] {
  return readdirSync(join(repoRoot, directory), {
    recursive: true,
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

function recipe(name: string): string {
  const line = repoFile("justfile")
    .split("\n")
    .find((candidate) => candidate.startsWith(`${name}:`));
  return line ?? "";
}

const GENERATED_FILES = new Set(["pnpm-lock.yaml"]);
const HASH_COMMENT_NAMES = new Set([
  ".npmrc",
  ".nvmrc",
  ".gitignore",
  ".dockerignore",
  ".prettierignore",
  ".editorconfig",
  ".env.example",
  "justfile",
  "Dockerfile",
]);
const HASH_COMMENT_EXTENSIONS = [".yaml", ".yml", ".sh", ".toml"];
const SEMICOLON_COMMENT_NAMES = new Set([".npmrc", ".editorconfig"]);
const BLOCK_COMMENT_EXTENSIONS = [".css"];

function baseName(path: string): string {
  return path.split("/").at(-1) ?? path;
}

function commentLines(path: string, content: string): number[] {
  const name = baseName(path);
  const hash =
    HASH_COMMENT_NAMES.has(name) ||
    HASH_COMMENT_EXTENSIONS.some((ext) => name.endsWith(ext));
  const semicolon = SEMICOLON_COMMENT_NAMES.has(name);
  const block = BLOCK_COMMENT_EXTENSIONS.some((ext) => name.endsWith(ext));
  return content.split("\n").flatMap((line, index) => {
    const isShebang = index === 0 && line.startsWith("#!");
    const hasHash = hash && !isShebang && /(^|\s)#/.test(line);
    const hasSemicolon = semicolon && /^\s*;/.test(line);
    const hasBlock =
      block && /\/\*|\/\//.test(line.replace(/https?:\/\/\S+/g, ""));
    return hasHash || hasSemicolon || hasBlock ? [index + 1] : [];
  });
}

describe("AC4 environment variables of §16.7 with .env.example", () => {
  it("ac4_env_example_lists_exactly_the_section_16_7_variables", () => {
    expect(repoFile(".env.example")).toBe(
      [
        "MYJCARD_API_INTERNAL_URL=http://127.0.0.1:8000",
        "MYJCARD_ENV=local",
        "LOG_LEVEL=debug",
        "OTEL_SDK_DISABLED=true",
        "",
      ].join("\n"),
    );
  });

  it("ac4_real_env_files_are_ignored_and_the_example_is_not", () => {
    const ignored = (path: string) => {
      try {
        execFileSync("git", ["check-ignore", "--quiet", path], {
          cwd: repoRoot,
        });
        return true;
      } catch {
        return false;
      }
    };
    expect(ignored(".env")).toBe(true);
    expect(ignored(".env.local")).toBe(true);
    expect(ignored(".env.example")).toBe(false);
  });

  it("ac4_no_next_public_variable_exists_anywhere_in_the_sources", () => {
    const files = [
      ...sourceFiles("src"),
      join(repoRoot, "next.config.ts"),
      join(repoRoot, ".env.example"),
    ];
    for (const file of files) {
      expect(readFileSync(file, "utf8"), file).not.toContain("NEXT_PUBLIC_");
    }
  });
});

describe("AC10 image of §16.10", () => {
  const dockerfile = repoFile("Dockerfile");
  const stages = dockerfile.split(/^FROM /m).filter(Boolean);

  it("ac10_base_and_runtime_use_the_same_node_24_slim_index_digest", () => {
    const bases = [...dockerfile.matchAll(/^FROM (\S+)/gm)].map(
      (match) => match[1],
    );
    const [node, ...rest] = bases;
    expect(node).toMatch(/^node:24\.\d+\.\d+-trixie-slim@sha256:[0-9a-f]{64}$/);
    expect(rest).toEqual(["base", "deps", node]);
  });

  it("ac10_has_deps_build_and_runtime_stages", () => {
    expect(
      [...dockerfile.matchAll(/ AS (\w+)$/gm)].map((match) => match[1]),
    ).toEqual(["base", "deps", "build", "runtime"]);
  });

  it("ac10_deps_installs_the_package_manager_version_without_corepack", () => {
    const deps = stages.find((stage) => stage.startsWith("base AS deps")) ?? "";
    expect(deps).toContain('require("./package.json").packageManager');
    expect(deps).toContain("--ignore-scripts");
    expect(deps).toContain("pnpm install --frozen-lockfile");
    expect(dockerfile).not.toMatch(/corepack enable/);
  });

  it("ac10_build_runs_pnpm_build", () => {
    const build =
      stages.find((stage) => stage.startsWith("deps AS build")) ?? "";
    expect(build).toContain("RUN pnpm build");
  });

  it("ac10_runtime_copies_only_standalone_static_public_and_licence", () => {
    const runtime = stages.at(-1) ?? "";
    expect(
      [...runtime.matchAll(/^COPY (.+)$/gm)].map((match) => match[1]),
    ).toEqual([
      "LICENSE ./",
      "--from=build /app/.next/standalone ./",
      "--from=build /app/.next/static ./.next/static",
      "--from=build /app/public ./public",
    ]);
  });

  it("ac10_runtime_removes_package_managers_and_runs_as_node", () => {
    const runtime = stages.at(-1) ?? "";
    expect(runtime).toContain("/usr/local/lib/node_modules/npm");
    expect(runtime).toContain("/usr/local/lib/node_modules/corepack");
    expect(runtime).toMatch(/^USER node$/m);
    expect(runtime).toMatch(/^CMD \["node", "server.js"\]$/m);
    expect(runtime).toContain("PORT=3000");
  });

  it("ac10_build_context_is_an_allowlist", () => {
    const lines = repoFile(".dockerignore").split("\n").filter(Boolean);
    expect(lines[0]).toBe("*");
    expect(lines.slice(1).every((line) => line.startsWith("!"))).toBe(true);
    expect(lines).not.toContain("!.env");
    expect(lines).not.toContain("!tests/");
  });
});

describe("AC11 just check runs eslint, prettier, tsc and vitest", () => {
  it("ac11_check_chains_every_gate", () => {
    expect(recipe("check")).toBe(
      "check: lockfiles install lint format typecheck test precommit",
    );
  });

  it.each([
    ["lint", "pnpm lint"],
    ["format", "pnpm format"],
    ["typecheck", "pnpm typecheck"],
    ["test", "pnpm test"],
    ["install", "pnpm install --frozen-lockfile"],
    ["lockfiles", "node scripts/check-lockfiles.mjs ."],
  ])("ac11_recipe_%s_runs %s", (name, command) => {
    const justfile = repoFile("justfile");
    expect(justfile).toMatch(
      new RegExp(
        `^${name}:.*\\n    ${command.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        "m",
      ),
    );
  });

  it("ac11_package_scripts_back_the_recipes", () => {
    expect(packageJson.scripts.lint).toBe("eslint .");
    expect(packageJson.scripts.format).toBe("prettier --check .");
    expect(packageJson.scripts.typecheck).toBe("tsc --noEmit");
    expect(packageJson.scripts.test).toBe("vitest run --coverage");
  });

  it("ac11_hooks_recipe_is_kept", () => {
    expect(recipe("hooks")).toBe('hooks: (_require "pre-commit")');
  });
});

describe("AC12 zero comments in config files", () => {
  const files = repositoryFiles().filter((path) => !GENERATED_FILES.has(path));

  it("ac12_the_scan_covers_the_config_files", () => {
    for (const expected of [
      ".npmrc",
      "pnpm-workspace.yaml",
      "justfile",
      "Dockerfile",
      ".env.example",
    ]) {
      expect(files).toContain(expected);
    }
  });

  it.each(
    files.filter((path) => commentLines(path, "#x\n;y\n/*z*/").length > 0),
  )("ac12_no_comments_in %s", (path) => {
    expect(commentLines(path, repoFile(path))).toEqual([]);
  });

  it("ac12_detector_finds_hash_semicolon_and_block_comments", () => {
    expect(
      commentLines("justfile", "# note\nrecipe:\n    echo hi # trailing\n"),
    ).toEqual([1, 3]);
    expect(commentLines(".npmrc", "; note\nsave-exact=true\n")).toEqual([1]);
    expect(
      commentLines(
        "src/app/globals.css",
        '/* note */\n@import "tailwindcss";\n',
      ),
    ).toEqual([1]);
    expect(
      commentLines("scripts/x.sh", '#!/usr/bin/env bash\necho "${#a}"\n'),
    ).toEqual([]);
  });

  it("ac12_generated_files_are_exempt_or_untracked", () => {
    expect(GENERATED_FILES).toEqual(new Set(["pnpm-lock.yaml"]));
    expect(repositoryFiles()).not.toContain("next-env.d.ts");
  });
});
