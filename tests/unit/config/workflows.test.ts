import { accessSync, constants, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

function repoFile(path: string): string {
  return readFileSync(join(repoRoot, path), "utf8");
}

const PIN = "<sha> # <version>";

function withoutPins(workflow: string): string {
  return workflow.replace(/@[0-9a-f]{40} # v\d+\.\d+\.\d+$/gm, `@${PIN}`);
}

describe("WP-007 workflows call the shared ones of myjcard-ci", () => {
  it("wp007_pull_requests_run_the_gate_and_build_the_image", () => {
    expect(withoutPins(repoFile(".github/workflows/ci.yml"))).toBe(
      `name: CI

on:
  pull_request:

permissions:
  contents: read

jobs:
  gate:
    permissions:
      contents: read
      security-events: write
    uses: Bastianciito/myjcard-ci/.github/workflows/web-gate.yml@${PIN}

  build:
    uses: Bastianciito/myjcard-ci/.github/workflows/image-build.yml@${PIN}
    with:
      image-check: scripts/image-smoke.sh
`,
    );
  });

  it("wp007_main_releases_on_push_weekly_and_by_hand", () => {
    expect(withoutPins(repoFile(".github/workflows/release.yml"))).toBe(
      `name: Release

on:
  push:
    branches: [main]
  schedule:
    - cron: "17 5 * * 1"
  workflow_dispatch:

permissions:
  contents: read

jobs:
  release:
    permissions:
      contents: write
      id-token: write
      issues: write
      packages: write
      pull-requests: write
    uses: Bastianciito/myjcard-ci/.github/workflows/service-release.yml@${PIN}
    with:
      image-check: scripts/image-smoke.sh
`,
    );
  });

  it("wp007_every_workflow_uses_the_same_version_of_myjcard_ci", () => {
    const pins = ["ci.yml", "release.yml"].flatMap((name) =>
      [
        ...repoFile(`.github/workflows/${name}`).matchAll(
          /Bastianciito\/myjcard-ci\/\S+@([0-9a-f]{40} # \S+)$/gm,
        ),
      ].map((match) => match[1]),
    );
    expect(pins).toHaveLength(3);
    expect(new Set(pins).size).toBe(1);
  });

  it("wp007_the_image_check_of_the_workflows_is_executable", () => {
    expect(() =>
      accessSync(join(repoRoot, "scripts/image-smoke.sh"), constants.X_OK),
    ).not.toThrow();
  });
});

describe("WP-007 release-please", () => {
  const config = JSON.parse(repoFile("release-please-config.json")) as {
    packages: Record<
      string,
      Record<string, unknown> & {
        "changelog-sections": { type: string; hidden?: boolean }[];
      }
    >;
  };
  const root = config.packages["."];

  it("wp007_the_first_version_is_0_1_0", () => {
    expect(Object.keys(config.packages)).toEqual(["."]);
    expect(root).toMatchObject({
      "release-type": "node",
      "package-name": "myjcard-web",
      "include-component-in-tag": false,
      "initial-version": "0.1.0",
      "bump-minor-pre-major": true,
    });
  });

  it("wp007_the_manifest_and_package_json_hold_the_same_version", () => {
    const manifest = JSON.parse(repoFile(".release-please-manifest.json"));
    const { version } = JSON.parse(repoFile("package.json"));
    expect(manifest).toEqual({ ".": version });
  });

  it("wp007_commit_types_that_change_the_image_cause_a_release", () => {
    const sections = root?.["changelog-sections"] ?? [];
    const visible = sections.filter(({ hidden }) => hidden !== true);
    expect(visible.map(({ type }) => type).sort()).toEqual(
      ["build", "deps", "feat", "fix", "perf", "refactor", "revert"].sort(),
    );
  });

  it("wp007_prettier_leaves_the_generated_changelog_alone", () => {
    expect(repoFile(".prettierignore").split("\n")).toContain("CHANGELOG.md");
  });
});

describe("WP-007 Dependabot", () => {
  const entries = repoFile(".github/dependabot.yml")
    .split(/^ {2}- /m)
    .slice(1);

  it("wp007_every_ecosystem_is_updated_weekly_after_7_days", () => {
    expect(
      entries.map((entry) => /^package-ecosystem: (.+)$/m.exec(entry)?.[1]),
    ).toEqual(["docker", "npm", "github-actions", "pre-commit"]);
    for (const entry of entries) {
      expect(entry).toContain("directory: /\n");
      expect(entry).toContain("interval: weekly");
      expect(entry).toContain("default-days: 7");
    }
  });

  it.each(["docker", "npm"])("wp007_updates_of_%s_cause_a_release", (name) => {
    const entry = entries.find((text) =>
      text.startsWith(`package-ecosystem: ${name}\n`),
    );
    expect(entry).toMatch(/commit-message:\n +prefix: fix\n/);
  });

  it("wp007_the_workflows_of_myjcard_ci_are_updated_together", () => {
    const entry = entries.find((text) =>
      text.startsWith("package-ecosystem: github-actions\n"),
    );
    expect(entry).toContain(
      'groups:\n      myjcard-ci:\n        patterns: ["Bastianciito/myjcard-ci*"]\n',
    );
  });

  it("wp007_node_stays_on_its_major_version", () => {
    for (const name of ["node", '"@types/node"']) {
      expect(repoFile(".github/dependabot.yml")).toContain(
        `- dependency-name: ${name}\n        update-types: ["version-update:semver-major"]`,
      );
    }
  });
});
