import { describe, expect, it } from "vitest";

import contract from "../../../openapi/openapi.json" with { type: "json" };

describe("WP-111 AC1 the contract of the merge of WP-107", () => {
  it.each([
    "/api/v1/notes",
    "/api/v1/notes/{note_id}",
    "/api/v1/decks/{deck_id}/notes",
    "/api/v1/cards/{card_id}",
    "/api/v1/note-types/{note_type_id}",
  ])("wp111_ac1_the_committed_contract_has %s", (path) => {
    expect(Object.keys(contract.paths)).toContain(path);
  });

  it("wp111_ac1_an_edit_can_delete_the_cards_it_empties", () => {
    expect(
      Object.keys(contract.components.schemas.NoteUpdate.properties),
    ).toContain("delete_cards");
  });
});

it("wp114_uses_the_wp108_note_contract", () => {
  const { CardDetail, NoteUpdate } = contract.components.schemas;
  expect(CardDetail.required).toContain("buried");
  expect(CardDetail.properties.buried.type).toBe("boolean");
  expect(NoteUpdate.properties.delete_cards).toMatchObject({
    type: "array",
    items: { type: "string", format: "uuid" },
  });
});
