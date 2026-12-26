import { describe, expect, it } from "vitest";

import { deckLineage, deckTree, fullName, subdecks } from "@/lib/decks/tree";

import { deck, sampleState, uuid } from "../../support/fake-api";

const { decks } = sampleState();

describe("WP-110 AC3 the deck tree", () => {
  it("wp110_ac3_children_hang_from_their_parent_sorted_by_name_in_spanish", () => {
    const tree = deckTree(decks);
    expect(tree.map(({ deck: item }) => item.name)).toEqual([
      "Inglés",
      "Japonés",
    ]);
    expect(tree[1]?.children.map(({ deck: item }) => item.name)).toEqual([
      "Kanji",
      "Vocabulario",
    ]);
  });

  it("wp110_ac3_a_deck_whose_parent_is_not_listed_is_still_shown", () => {
    const tree = deckTree([deck(7, "Huérfano", { parent_id: uuid(8) })]);
    expect(tree).toHaveLength(1);
  });

  it("wp110_ac3_subdecks_at_any_depth_are_found", () => {
    const deep = [...decks, deck(5, "N3", { parent_id: uuid(2) })];
    expect(subdecks(deep, uuid(1)).map(({ name }) => name)).toEqual([
      "Kanji",
      "Vocabulario",
      "N3",
    ]);
  });

  it("wp110_ac4_the_path_goes_from_the_first_level_to_the_deck", () => {
    expect(deckLineage(decks, uuid(2)).map(({ name }) => name)).toEqual([
      "Japonés",
      "Vocabulario",
    ]);
    expect(fullName(decks, uuid(2))).toBe("Japonés::Vocabulario");
    expect(deckLineage(decks, uuid(77))).toEqual([]);
  });

  it("wp110_ac4_a_cycle_in_the_answer_does_not_hang_the_page", () => {
    const loop = [
      deck(1, "a", { parent_id: uuid(2) }),
      deck(2, "b", { parent_id: uuid(1) }),
    ];
    expect(deckLineage(loop, uuid(1))).toHaveLength(2);
    expect(subdecks(loop, uuid(1))).toHaveLength(1);
  });
});
