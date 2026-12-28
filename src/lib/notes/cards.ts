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

export function logicalDay(
  now: Date,
  timezone: string,
  dayStartHour: number,
): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((found) => found.type === type)?.value);
  const earlier = part("hour") < dayStartHour ? 1 : 0;
  return new Date(
    Date.UTC(part("year"), part("month") - 1, part("day") - earlier),
  )
    .toISOString()
    .slice(0, 10);
}

export function isBuried(card: Card, today: string): boolean {
  return card.buried_until !== null && card.buried_until > today;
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
  today: string,
): string[] {
  const lines: string[] = [];
  if (before.suspended !== after.suspended) {
    lines.push(after.suspended ? texts.nowSuspended : texts.nowActive);
  }
  if (isBuried(before, today) !== isBuried(after, today)) {
    lines.push(isBuried(after, today) ? texts.nowBuried : texts.nowUnburied);
  }
  if (before.deck_id !== after.deck_id) {
    lines.push(texts.nowInDeck(deckName(decks, after.deck_id)));
  }
  if (before.state !== after.state) {
    lines.push(texts.nowState(texts.states[after.state]));
  }
  return lines;
}
