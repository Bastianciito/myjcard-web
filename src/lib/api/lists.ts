import { apiClient } from "@/lib/api/client";
import { attempt, type Outcome } from "@/lib/api/outcome";
import type { components } from "@/lib/api/schema";

export type Deck = components["schemas"]["DeckDetail"];
export type Preset = components["schemas"]["PresetDetail"];
export type NoteType = components["schemas"]["NoteTypeSummary"];

type Page<Item> = { items: Item[]; next_cursor: string | null };
type Query = { limit: number; cursor?: string };

const PAGE_SIZE = 200;

async function allPages<Item>(
  read: (query: Query) => Promise<Outcome<Page<Item>>>,
): Promise<Outcome<Item[]>> {
  const items: Item[] = [];
  let cursor: string | null = null;
  do {
    const page: Outcome<Page<Item>> = await read({
      limit: PAGE_SIZE,
      ...(cursor === null ? {} : { cursor }),
    });
    if (!page.ok) {
      return page;
    }
    items.push(...page.data.items);
    cursor = page.data.next_cursor;
  } while (cursor !== null);
  return { ok: true, data: items };
}

export function allDecks(): Promise<Outcome<Deck[]>> {
  return allPages((query) =>
    attempt(() => apiClient().GET("/api/v1/decks", { params: { query } })),
  );
}

export function allPresets(): Promise<Outcome<Preset[]>> {
  return allPages((query) =>
    attempt(() => apiClient().GET("/api/v1/presets", { params: { query } })),
  );
}

export function allNoteTypes(): Promise<Outcome<NoteType[]>> {
  return allPages((query) =>
    attempt(() => apiClient().GET("/api/v1/note-types", { params: { query } })),
  );
}

export function required<Data>(outcome: Outcome<Data>, what: string): Data {
  if (!outcome.ok) {
    throw new Error(`${what} could not be read: ${outcome.failure.status}`);
  }
  return outcome.data;
}
