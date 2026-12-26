import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

describe("WP-110 AC7 the words of section 4", () => {
  it("wp110_ac7_the_catalogue_says_carta_and_never_tarjeta", () => {
    const catalogue = readFileSync(
      new URL("../../../src/messages/es.ts", import.meta.url),
      "utf8",
    );
    expect(catalogue).not.toMatch(/tarjeta/i);
    expect(catalogue).toContain("Cartas nuevas al día");
  });
});
