import { describe, expect, it } from "vitest";

import { searchExcess } from "@/lib/notes/search";

const words = (count: number) =>
  Array.from({ length: count }, (_, index) => `c${index}`);

const startOfLast = (q: string) =>
  [...q.slice(0, q.lastIndexOf(" ") + 1)].length;

describe("WP-111 AC2 the limits of a search", () => {
  it("wp111_ac2_more_than_500_characters_is_too_long", () => {
    expect(searchExcess("a".repeat(501), 500)).toBe("length");
    expect(searchExcess("😀".repeat(500), 3)).toBeUndefined();
  });

  it.each([
    ["words", words(21).join(" ")],
    ["quoted words", [...words(19), '"dos palabras"', "z"].join(" ")],
    ["words after an emoji", ["😀", ...words(20)].join(" ")],
  ])("wp111_ac2_a_21st_condition_is_one_too_many %s", (_, q) => {
    expect(searchExcess(q, startOfLast(q))).toBe("conditions");
  });

  it.each([
    ["an early word", words(25).join(" "), 3],
    ["inside a late word", `${"a ".repeat(24)}tag:`, 52],
    ["a lone dash", `${"a ".repeat(24)}-`, 48],
    ["empty quotes", `${"a ".repeat(24)}""`, 48],
    ["no position", words(25).join(" "), undefined],
  ])("wp111_ac2_another_fault_is_not_a_limit: %s", (_, q, at) => {
    expect(searchExcess(q, at)).toBeUndefined();
  });
});
