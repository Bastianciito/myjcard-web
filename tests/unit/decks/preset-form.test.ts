import { describe, expect, it } from "vitest";

import {
  createBody,
  draftOf,
  errorFields,
  mergeChanged,
  newDraft,
  readDraft,
  updateBody,
  type Draft,
} from "@/lib/presets/form";
import { formatSteps, parseSteps } from "@/lib/presets/steps";

import { preset, presetOptions } from "../../support/fake-api";

function valuesOf(draft: Draft) {
  const read = readDraft(draft);
  if (read.values === undefined) {
    throw new Error(`not readable: ${read.unreadable.join()}`);
  }
  return read.values;
}

describe("WP-110 AC5 learning steps as text", () => {
  it.each([
    [[60, 600], "1m 10m"],
    [[30, 3600, 86400, 90000], "30s 1h 1d 25h"],
    [[], ""],
  ])("wp110_ac5_seconds_%j_read_%j", (seconds, text) => {
    expect(formatSteps(seconds)).toBe(text);
    expect(parseSteps(text)).toEqual(seconds);
  });

  it("wp110_ac5_commas_and_spaces_separate_steps", () => {
    expect(parseSteps(" 1m, 10 m ")).toBeUndefined();
    expect(parseSteps(" 1m, 10m ")).toEqual([60, 600]);
  });

  it.each(["10", "m", "1.5m", "1w", `${"9".repeat(400)}d`])(
    "wp110_ac5_%j_is_no_step",
    (text) => {
      expect(parseSteps(text)).toBeUndefined();
    },
  );
});

describe("WP-110 AC5 the preset form", () => {
  it("wp110_ac5_a_new_preset_starts_with_the_defaults_of_section_4_14", () => {
    expect(createBody(valuesOf({ ...newDraft(), name: "Nuevo" }))).toEqual({
      name: "Nuevo",
      desired_retention: 0.9,
      options: {
        ...presetOptions(),
        new_order: undefined,
      },
    });
  });

  it("wp110_ac5_sm2_is_never_sent", () => {
    const body = createBody(valuesOf({ ...newDraft(), name: "Nuevo" }));
    expect(JSON.stringify(body)).not.toContain("algorithm");
    expect(JSON.stringify(body)).not.toContain("sm2");
  });

  it("wp110_ac5_a_decimal_comma_is_read", () => {
    const values = valuesOf({ ...newDraft(), desired_retention: "0,85" });
    expect(values.desired_retention).toBe(0.85);
  });

  it("wp110_ac5_text_that_is_no_number_is_not_sent", () => {
    const read = readDraft({
      ...newDraft(),
      new_per_day: "muchas",
      maximum_interval: "",
      learning_steps: "pronto",
      fsrs_params: "1 dos",
    });
    expect(read.values).toBeUndefined();
    expect(read.unreadable).toEqual([
      "new_per_day",
      "learning_steps",
      "maximum_interval",
      "fsrs_params",
    ]);
  });

  it("wp110_ac5_weights_are_21_numbers_or_the_ones_of_the_library", () => {
    const weights = Array.from({ length: 21 }, (_, at) => at / 10);
    const text = `[${weights.join(", ")}]`;
    expect(
      valuesOf({ ...newDraft(), fsrs_params: text }).fsrs_params,
    ).toEqual(weights);
    expect(valuesOf(newDraft()).fsrs_params).toBeNull();
  });

  it("wp110_ac5_only_what_changed_is_sent", () => {
    const base = preset();
    const draft = { ...draftOf(base), new_per_day: "30", bury_new: true };
    expect(updateBody(base, valuesOf(draft))).toEqual({
      options: { new_per_day: 30, bury_new: true },
    });
    expect(updateBody(base, valuesOf(draftOf(base)))).toBeUndefined();
  });

  it("wp110_ac5_clearing_the_weights_sends_null", () => {
    const base = preset({ fsrs_params: Array(21).fill(1) });
    const draft = { ...draftOf(base), fsrs_params: "" };
    expect(updateBody(base, valuesOf(draft))).toEqual({ fsrs_params: null });
  });

  it("wp110_ac5_the_errors_of_the_api_name_their_fields", () => {
    const errors = [
      ["body", "name"],
      ["body", "options", "learning_steps", 1],
      ["body", "desired_retention"],
      ["body", "options", "unknown"],
      ["query", "limit"],
    ].map((loc) => ({ loc, msg: "no", type: "value_error" }));
    expect(errorFields(errors)).toEqual({
      name: {},
      learning_steps: { position: 2 },
      desired_retention: {},
    });
  });
});

describe("WP-110 AC6 a preset changed in another tab", () => {
  const base = preset();
  const fresh = preset({
    version: 2,
    name: "Diario",
    options: presetOptions({ new_per_day: 25, reviews_per_day: 100 }),
  });

  it("wp110_ac6_untouched_fields_take_the_new_value_and_edited_ones_stay", () => {
    const draft = { ...draftOf(base), new_per_day: "50", bury_new: true };
    const merged = mergeChanged(base, fresh, draft);
    expect(merged.draft).toMatchObject({
      name: "Diario",
      new_per_day: "50",
      reviews_per_day: "100",
      bury_new: true,
    });
    expect(merged.changes).toEqual([
      {
        field: "name",
        before: "Predeterminado",
        after: "Diario",
        isKept: false,
      },
      { field: "new_per_day", before: "20", after: "25", isKept: true },
      { field: "reviews_per_day", before: "200", after: "100", isKept: false },
    ]);
  });
});
