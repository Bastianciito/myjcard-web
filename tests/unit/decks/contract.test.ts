import { describe, expect, it } from "vitest";

import contract from "../../../openapi/openapi.json" with { type: "json" };

describe("WP-110 AC1 the contract of the merge of WP-106", () => {
  it.each([
    "/api/v1/decks",
    "/api/v1/decks/stats",
    "/api/v1/decks/{deck_id}",
    "/api/v1/decks/{deck_id}/stats",
    "/api/v1/presets",
    "/api/v1/presets/{preset_id}",
  ])("wp110_ac1_the_committed_contract_has %s", (path) => {
    expect(Object.keys(contract.paths)).toContain(path);
  });
});
