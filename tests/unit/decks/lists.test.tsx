import { afterEach, describe, expect, it, vi } from "vitest";

import { attempt } from "@/lib/api/outcome";
import { allDecks, allPresets } from "@/lib/api/lists";
import { apiClient } from "@/lib/api/client";

import { emptyState, sampleState } from "../../support/fake-api";
import { stubApi } from "../../support/stub-api";

const replacePage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/navigation", () => ({ replacePage }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WP-110 AC3 every page of GET /decks is read", () => {
  it("wp110_ac3_decks_of_all_pages_are_joined", async () => {
    const api = stubApi({ ...sampleState(), pageSize: 3 });
    const outcome = await allDecks();
    expect(outcome.ok && outcome.data.map(({ name }) => name)).toEqual([
      "Japonés",
      "Vocabulario",
      "Kanji",
      "Inglés",
    ]);
    expect(api.sent).toHaveLength(2);
  });

  it("wp110_ac3_a_failed_page_fails_the_whole_list", async () => {
    const api = stubApi(emptyState());
    api.control.isOffline = true;
    expect(await allDecks()).toEqual({
      ok: false,
      failure: { status: 0, code: "offline", errors: [] },
    });
  });

  it("wp110_ac5_presets_of_all_pages_are_joined", async () => {
    stubApi({ ...sampleState(), pageSize: 1 });
    const outcome = await allPresets();
    expect(outcome.ok && outcome.data).toHaveLength(2);
  });
});

describe("WP-110 AC6 the outcome of a call", () => {
  it("wp110_ac6_a_problem_keeps_its_code_and_field_errors", async () => {
    stubApi(sampleState());
    const outcome = await attempt(() =>
      apiClient().POST("/api/v1/decks", { body: { name: " " } }),
    );
    expect(outcome).toMatchObject({
      ok: false,
      failure: {
        status: 422,
        code: "validation_error",
        errors: [{ loc: ["body", "name"] }],
      },
    });
  });

  it("wp110_ac6_an_error_that_is_no_api_error_is_not_swallowed", async () => {
    await expect(
      attempt(() => Promise.reject(new Error("NEXT_REDIRECT"))),
    ).rejects.toThrow("NEXT_REDIRECT");
  });
});
