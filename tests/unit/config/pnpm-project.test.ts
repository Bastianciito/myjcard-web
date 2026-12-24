import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import packageJson from "../../../package.json" with { type: "json" };

function repoFile(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
}

const INSTALL_HOOKS = ["preinstall", "install", "postinstall"];

function installedManifests(): string[] {
  const store = fileURLToPath(
    new URL("../../../node_modules/.pnpm", import.meta.url),
  );
  return readdirSync(store, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "node_modules")
    .flatMap((entry) => {
      const modules = join(store, entry.name, "node_modules");
      return readdirSync(modules).flatMap((name) =>
        name.startsWith("@")
          ? readdirSync(join(modules, name)).map((scoped) =>
              join(modules, name, scoped),
            )
          : [join(modules, name)],
      );
    })
    .map((directory) => join(directory, "package.json"))
    .filter((manifest) => existsSync(manifest));
}

function packagesWithInstallScripts(): string[] {
  return installedManifests().flatMap((manifest) => {
    const pkg = JSON.parse(readFileSync(manifest, "utf8")) as {
      name: string;
      version: string;
      scripts?: Record<string, string>;
      gypfile?: boolean;
    };
    const hooks = INSTALL_HOOKS.filter(
      (hook) => pkg.scripts?.[hook] !== undefined,
    );
    return hooks.length > 0 || pkg.gypfile === true
      ? [`${pkg.name}@${pkg.version}`]
      : [];
  });
}

function allDependencies(): Record<string, string> {
  return { ...packageJson.dependencies, ...packageJson.devDependencies };
}

describe("AC2 pnpm project of §16.2–§16.5", () => {
  it("ac2_package_manager_pins_an_exact_pnpm_10", () => {
    expect(packageJson.packageManager).toMatch(
      /^pnpm@10\.\d+\.\d+\+sha512\.[0-9a-f]{128}$/,
    );
  });

  it("ac2_node_24_is_pinned_in_nvmrc_and_engines", () => {
    expect(repoFile(".nvmrc")).toMatch(/^24\.\d+\.\d+\n$/);
    expect(packageJson.engines).toEqual({ node: "24.x" });
  });

  it("wp007_nvmrc_pins_the_node_version_of_every_image_stage", () => {
    const versions = [
      ...repoFile("Dockerfile").matchAll(/^FROM node:([\d.]+)-/gm),
    ].map((match) => match[1]);
    expect(versions).toHaveLength(2);
    expect(new Set(versions)).toEqual(new Set([repoFile(".nvmrc").trim()]));
  });

  const reviewedExclusions =
    /^minimumReleaseAgeExclude:\n(?: {2}- "?(?:@[\w.-]+\/)?[\w.-]+@\d+\.\d+\.\d+(?:-[\w.]+)?"?\n)+/m;

  it("ac2_pnpm_workspace_is_exactly_section_16_4_without_comments", () => {
    expect(
      repoFile("pnpm-workspace.yaml").replace(reviewedExclusions, ""),
    ).toBe("minimumReleaseAge: 10080\nonlyBuiltDependencies: []\n");
  });

  it.each([
    ['minimumReleaseAgeExclude:\n  - next@16.5.2\n  - "@swc/x@1.0.1"\n', true],
    ["minimumReleaseAgeExclude:\n  - next\n", false],
    ["minimumReleaseAgeExclude:\n  - next@^16.5.2\n", false],
    ['minimumReleaseAgeExclude:\n  - "*"\n', false],
  ])("wp007_an_exclusion_names_one_exact_version %j", (text, isAllowed) => {
    expect(text.replace(reviewedExclusions, "") === "").toBe(isAllowed);
  });

  it("wp007_readme_explains_a_security_update_that_the_wait_blocks", () => {
    const readme = repoFile("README.md");
    expect(readme).toContain("minimumReleaseAgeExclude");
    expect(readme).toContain("CI does not enforce the wait");
    expect(readme).toContain("`pnpm update <package>@<version>`");
    expect(readme).toContain("`pnpm update --depth Infinity <package>`");
    expect(readme).not.toContain("only versions published at least 7 days ago");
    expect(readme).toContain("`pnpm why <package>`");
    expect(readme).toContain("go straight to `overrides`");
  });

  it("wp007_readme_excludes_next_with_the_packages_of_its_release", () => {
    const readme = repoFile("README.md").replace(/^ {3}/gm, "");
    const example = reviewedExclusions.exec(readme)?.[0] ?? "";
    const names = [...example.matchAll(/^ {2}- "?(.+)@([\d.]+)"?$/gm)];
    const packages = names.map((match) => match[1]);
    expect(packages).toEqual(expect.arrayContaining(["next", "@next/env"]));
    expect(
      packages.filter((name) => name?.startsWith("@next/swc-")),
    ).toHaveLength(8);
    expect(new Set(names.map((match) => match[2])).size).toBe(1);
    expect(readme).toContain(
      "`pnpm view <package>@<version> dependencies optionalDependencies`",
    );
  });

  it("ac2_npmrc_is_exactly_section_16_4_without_comments", () => {
    expect(repoFile(".npmrc")).toBe("engine-strict=true\nsave-exact=true\n");
  });

  it("ac2_single_package_without_workspaces", () => {
    expect(packageJson).not.toHaveProperty("workspaces");
    expect(repoFile("pnpm-workspace.yaml")).not.toContain("packages:");
  });

  it("ac2_lockfile_is_present_and_locks_this_package_manager_generation", () => {
    expect(repoFile("pnpm-lock.yaml")).toMatch(/^lockfileVersion: '9\.0'\n/);
  });

  it("ac2_every_dependency_is_saved_exact", () => {
    for (const [name, version] of Object.entries(allDependencies())) {
      expect(version, name).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });

  it("ac2_no_install_script_is_allowed_to_run", () => {
    expect(packageJson).not.toHaveProperty("pnpm");
    expect(repoFile("pnpm-workspace.yaml")).toContain(
      "onlyBuiltDependencies: []",
    );
  });

  it("ac2_no_installed_package_needs_an_install_script", () => {
    expect(installedManifests().length).toBeGreaterThan(100);
    expect([...new Set(packagesWithInstallScripts())]).toEqual([]);
  });

  it("ac2_package_has_no_lifecycle_scripts", () => {
    for (const hook of ["preinstall", "install", "postinstall", "prepare"]) {
      expect(packageJson.scripts).not.toHaveProperty(hook);
    }
  });
});

describe("AC3 scripts of §16.6", () => {
  it("ac3_scripts_match_the_table_exactly", () => {
    expect(packageJson.scripts).toEqual({
      dev: "next dev --experimental-https --experimental-https-key certificates/localhost-key.pem --experimental-https-cert certificates/localhost.pem --hostname localhost --port 3000",
      build: "next build",
      start: "node .next/standalone/server.js",
      lint: "eslint .",
      format: "prettier --check .",
      typecheck: "tsc --noEmit",
      test: "vitest run --coverage",
      "test:e2e": "playwright test",
      "gen:api":
        "openapi-typescript openapi/openapi.json -o src/lib/api/schema.d.ts",
    });
  });
});
