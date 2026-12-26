import { describe, expect, it } from "vitest";

import { draftOf, newDraft, readDraft } from "@/lib/presets/form";

import { preset } from "../../support/fake-api";

const WHOLE = [
  "new_per_day",
  "reviews_per_day",
  "maximum_interval",
  "leech_threshold",
] as const;

describe("WP-110 AC5 whole numbers are digits only", () => {
  it.each(
    WHOLE.flatMap((field) =>
      ["1.000", "1,000", "10.000", "20.5", "20,5", "-1", "1e3", "1 000"]
        .concat("9".repeat(20))
        .map((text) => [field, text] as const),
    ),
  )("wp110_ac5_%s_refuses_%s", (field, text) => {
    expect(readDraft({ ...newDraft(), [field]: text })).toEqual({
      unreadable: [field],
    });
  });

  it.each(WHOLE)("wp110_ac5_%s_reads_digits", (field) => {
    const read = readDraft({ ...newDraft(), name: "n", [field]: " 1000 " });
    expect(read.values?.options[field]).toBe(1000);
  });
});

describe("WP-110 AC5 very small weights", () => {
  it("wp110_ac5_a_weight_written_with_an_exponent_can_be_edited", () => {
    const weights = [1e-7, 2.5e-9, ...Array<number>(19).fill(1)];
    const draft = draftOf(preset({ fsrs_params: weights }));
    expect(draft.fsrs_params).toContain("1e-7");
    expect(readDraft(draft).values?.fsrs_params).toEqual(weights);
  });
});
