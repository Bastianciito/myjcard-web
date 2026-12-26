import type { Deck } from "@/lib/api/lists";

export type DeckNode = { deck: Deck; children: DeckNode[] };

const byName = new Intl.Collator("es", { sensitivity: "base", numeric: true });

function sorted(decks: Deck[]): Deck[] {
  return decks.toSorted((one, other) => byName.compare(one.name, other.name));
}

function childrenByParent(decks: Deck[]): Map<string | null, Deck[]> {
  const ids = new Set(decks.map(({ id }) => id));
  const children = new Map<string | null, Deck[]>();
  for (const deck of sorted(decks)) {
    const parent =
      deck.parent_id !== null && ids.has(deck.parent_id)
        ? deck.parent_id
        : null;
    children.set(parent, [...(children.get(parent) ?? []), deck]);
  }
  return children;
}

export function deckTree(decks: Deck[]): DeckNode[] {
  const children = childrenByParent(decks);
  const nodes = (parent: string | null): DeckNode[] =>
    (children.get(parent) ?? []).map((deck) => ({
      deck,
      children: nodes(deck.id),
    }));
  return nodes(null);
}

export function subdecks(decks: Deck[], id: string): Deck[] {
  const children = childrenByParent(decks);
  const seen = new Set([id]);
  const below = (parent: string): Deck[] =>
    (children.get(parent) ?? []).flatMap((deck) => {
      if (seen.has(deck.id)) {
        return [];
      }
      seen.add(deck.id);
      return [deck, ...below(deck.id)];
    });
  return below(id);
}

export function deckLineage(decks: Deck[], id: string): Deck[] {
  const byId = new Map(decks.map((deck) => [deck.id, deck]));
  const lineage: Deck[] = [];
  let deck = byId.get(id);
  while (deck !== undefined && !lineage.includes(deck)) {
    lineage.unshift(deck);
    deck = byId.get(deck.parent_id ?? "");
  }
  return lineage;
}

export function fullName(decks: Deck[], id: string): string {
  return deckLineage(decks, id)
    .map(({ name }) => name)
    .join("::");
}
