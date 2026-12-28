import type { Deck } from "@/lib/api/lists";
import type { components } from "@/lib/api/schema";
import { fullName } from "@/lib/decks/tree";
import { messages } from "@/messages/es";

export type Card = components["schemas"]["CardDetail"];
type NoteType = components["schemas"]["NoteTypeDetail"];

const { cards: texts } = messages.note;

export function cardName(card: Card, type: NoteType): string {
  if (type.kind === "cloze") {
    return texts.clozeName(card.ord);
  }
  const template = type.templates.find(({ id }) => id === card.template_id);
  return template?.name ?? texts.unknown;
}

export function deckName(decks: Deck[], id: string): string {
  return fullName(decks, id) || messages.decks.otherDeck;
}

export function newest(shown: Card[], answered: Card[]): Card[] {
  return answered.map((card) => {
    const known = shown.find(({ id }) => id === card.id);
    return known && known.version > card.version ? known : card;
  });
}

export function dueDate(due: string, timezone: string): string {
  return new Intl.DateTimeFormat("es", {
    timeZone: timezone,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(due));
}

export function cardChanges(
  before: Card,
  after: Card,
  decks: Deck[],
): string[] {
  const lines: string[] = [];
  if (before.suspended !== after.suspended) {
    lines.push(after.suspended ? texts.nowSuspended : texts.nowActive);
  }
  if (before.buried !== after.buried) {
    lines.push(after.buried ? texts.nowBuried : texts.nowUnburied);
  }
  if (before.deck_id !== after.deck_id) {
    lines.push(texts.nowInDeck(deckName(decks, after.deck_id)));
  }
  if (before.state !== after.state) {
    lines.push(texts.nowState(texts.states[after.state]));
  }
  return lines;
}
