import { describe, expect, it } from "vitest";

import {
  answer,
  deck,
  emptyState,
  presetOptions,
  sampleState,
  uuid,
  type FakeState,
} from "../../support/fake-api";

function ask(
  method: string,
  path: string,
  body?: unknown,
  state: FakeState = sampleState(),
  query = "",
) {
  const sent = answer(state, {
    method,
    path: `/api/v1/${path}`,
    search: new URLSearchParams(query),
    ifMatch: '"1"',
    body,
  });
  return {
    status: sent.status,
    code: (sent.body as { code?: string } | undefined)?.code,
  };
}

const PRESET = "presets/" + uuid(901);
const refused = { status: 422, code: "validation_error" };

function tenLevels(): FakeState {
  return emptyState({
    decks: Array.from({ length: 10 }, (_, level) =>
      deck(level + 1, `n${level}`, {
        parent_id: level === 0 ? null : uuid(level),
      }),
    ).concat(deck(20, "suelto")),
  });
}

describe("WP-110 AC8 the fake API refuses what the real one refuses", () => {
  it.each(["limit=0", "limit=201", "limit=a"])(
    "wp110_ac8_refuses_%s",
    (query) => {
      for (const path of ["decks", "presets"]) {
        expect(ask("GET", path, undefined, sampleState(), query)).toEqual(
          refused,
        );
      }
    },
  );

  it.each([
    ["a fraction", { options: { new_per_day: 20.5 } }],
    ["text as a number", { options: { reviews_per_day: "2" } }],
    ["too many steps", { options: { learning_steps: Array(11).fill(1) } }],
    ["a fraction of a step", { options: { relearning_steps: [1.5] } }],
    ["a number as a flag", { options: { bury_new: 1 } }],
    ["an unknown choice", { options: { leech_action: "delete" } }],
    ["an unknown option", { options: { colour: "red" } }],
    ["an unknown field", { colour: "red" }],
    ["a long name", { name: "a".repeat(101) }],
    ["a weight that is text", { fsrs_params: Array(21).fill("1") }],
  ])("wp110_ac8_refuses_%s_in_a_preset", (_name, body) => {
    expect(ask("PATCH", PRESET, body)).toEqual(refused);
    expect(ask("POST", "presets", { name: "n", ...body })).toEqual(refused);
  });

  it("wp110_ac8_refuses_sm2", () => {
    expect(ask("PATCH", PRESET, { algorithm: "sm2" })).toEqual({
      status: 422,
      code: "algorithm_not_available",
    });
  });

  it.each(["A::B", ":a", "a:", "a".repeat(101), "a\u0007"])(
    "wp110_ac8_refuses_the_deck_name_%j",
    (name) => {
      expect(ask("POST", "decks", { name })).toEqual(refused);
      expect(ask("PATCH", `decks/${uuid(4)}`, { name })).toEqual(refused);
    },
  );

  it.each([
    ["an unknown field", { name: "n", colour: "red" }, refused],
    [
      "an unknown parent",
      { name: "n", parent_id: uuid(77) },
      { status: 404, code: "deck_not_found" },
    ],
    [
      "an unknown preset",
      { name: "n", preset_id: uuid(77) },
      { status: 404, code: "preset_not_found" },
    ],
  ])("wp110_ac8_refuses_%s_of_a_deck", (_name, body, expected) => {
    expect(ask("POST", "decks", body)).toEqual(expected);
    expect(ask("PATCH", `decks/${uuid(4)}`, body)).toEqual(expected);
  });

  it("wp110_ac8_refuses_an_eleventh_level", () => {
    const deep = { status: 422, code: "deck_too_deep" };
    expect(
      ask("POST", "decks", { name: "n", parent_id: uuid(10) }, tenLevels()),
    ).toEqual(deep);
    expect(
      ask("PATCH", `decks/${uuid(20)}`, { parent_id: uuid(10) }, tenLevels()),
    ).toEqual(deep);
  });

  it("wp110_ac8_keeps_accepting_what_the_real_one_accepts", () => {
    expect(
      ask("POST", "presets", { name: "n", options: presetOptions() }).status,
    ).toBe(201);
    expect(
      ask("POST", "decks", {
        name: " a:b ",
        parent_id: uuid(4),
        preset_id: uuid(901),
      }).status,
    ).toBe(201);
    expect(
      ask("GET", "decks", undefined, sampleState(), "limit=200").status,
    ).toBe(200);
  });
});
