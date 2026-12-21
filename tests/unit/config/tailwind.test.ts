import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import packageJson from "../../../package.json" with { type: "json" };
import postcssConfig from "../../../postcss.config.mjs";

function repoFile(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
}

function major(version: string): number {
  return Number(version.split(".")[0]);
}

function installedVersion(name: string): string {
  const manifest = JSON.parse(
    repoFile(`node_modules/${name}/package.json`),
  ) as {
    version: string;
  };
  return manifest.version;
}

describe("AC6 Tailwind CSS v4 through its PostCSS plugin", () => {
  it("ac6_tailwind_and_its_postcss_plugin_are_major_4", () => {
    expect(major(packageJson.dependencies.tailwindcss)).toBe(4);
    expect(major(packageJson.dependencies["@tailwindcss/postcss"])).toBe(4);
    expect(major(installedVersion("tailwindcss"))).toBe(4);
    expect(major(installedVersion("@tailwindcss/postcss"))).toBe(4);
  });

  it("ac6_postcss_runs_only_the_tailwind_v4_plugin", () => {
    expect(postcssConfig).toEqual({ plugins: { "@tailwindcss/postcss": {} } });
  });

  it("ac6_global_stylesheet_imports_tailwind_first", () => {
    expect(repoFile("src/app/globals.css").split("\n")[0]).toBe(
      '@import "tailwindcss";',
    );
  });

  it("ac6_root_layout_loads_the_global_stylesheet", () => {
    expect(repoFile("src/app/layout.tsx")).toContain('import "./globals.css";');
  });

  it("ac6_shadcn_config_points_at_the_tailwind_v4_stylesheet", () => {
    const shadcn = JSON.parse(repoFile("components.json")) as {
      tailwind: { config: string; css: string };
    };
    expect(shadcn.tailwind).toMatchObject({
      config: "",
      css: "src/app/globals.css",
    });
  });
});
