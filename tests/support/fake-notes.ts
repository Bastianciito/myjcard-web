import type { components } from "../../src/lib/api/schema";
import type { FakeAnswer, FakeRequest, FakeState } from "./fake-api";

type Schemas = components["schemas"];
export type NoteType = Schemas["NoteTypeDetail"];
export type Note = Schemas["NoteDetail"];
type Card = Schemas["CardDetail"];

const CREATED_AT = "2026-12-01T12:00:00Z";
const DEFAULT_PAGE = 50;
const MOST_CARDS = 100;
const MOST_TAGS = 50;
const LONGEST_FIELD = 20_000;

function id(number: number): string {
  return `0190b000-0000-7000-8000-${String(number).padStart(12, "0")}`;
}

export const BASIC_ID = id(1);
export const REVERSIBLE_ID = id(2);
export const CLOZE_ID = id(3);

function noteType(
  number: number,
  name: string,
  fields: string[],
  templates: [string, string][],
  kind: NoteType["kind"] = "standard",
): NoteType {
  return {
    id: id(number),
    name,
    kind,
    allow_duplicates: false,
    css: "",
    version: 1,
    created_at: CREATED_AT,
    fields: fields.map((field, index) => ({
      id: id(number * 100 + index),
      name: field,
    })),
    templates: templates.map(([templateName, front], index) => ({
      id: id(number * 100 + 50 + index),
      name: templateName,
      front,
      back: "{{FrontSide}}",
    })),
  };
}

export function noteTypes(): NoteType[] {
  return [
    noteType(1, "Básica", ["Anverso", "Reverso"], [["Carta 1", "Anverso"]]),
    noteType(
      2,
      "Básica + inversa",
      ["Anverso", "Reverso"],
      [
        ["Directa", "Anverso"],
        ["Inversa", "Reverso"],
      ],
    ),
    noteType(3, "Cloze", ["Texto", "Extra"], [["Cloze", "Texto"]], "cloze"),
  ];
}

export function card(
  number: number,
  noteId: string,
  deckId: string,
  templateId: string,
  changes: Partial<Card> = {},
): Card {
  return {
    id: id(10_000 + number),
    note_id: noteId,
    deck_id: deckId,
    template_id: templateId,
    ord: 0,
    state: "new",
    due: null,
    interval_days: 0,
    reps: 0,
    lapses: 0,
    last_review: null,
    suspended: false,
    buried: false,
    buried_until: null,
    version: 1,
    ...changes,
  };
}

export const noteId = (number: number) => id(1000 + number);

export function note(
  number: number,
  type: NoteType,
  values: string[],
  deckId: string,
  changes: Partial<Note> = {},
): Note {
  const self = noteId(number);
  const fields = Object.fromEntries(
    type.fields.map(({ name }, index) => [name, values[index] ?? ""]),
  );
  return {
    id: self,
    note_type_id: type.id,
    fields,
    tags: [],
    cards: planned(type, fields).map(({ template_id, ord }, index) =>
      card(number * 10 + index, self, deckId, template_id, { ord }),
    ),
    version: 1,
    created_at: CREATED_AT,
    updated_at: CREATED_AT,
    ...changes,
  };
}

function clozes(text: string): number[] {
  const numbers = [...text.matchAll(/\{\{c([1-9]\d{0,2})::/g)].map((found) =>
    Number(found[1]),
  );
  return [...new Set(numbers)].toSorted((one, other) => one - other);
}

function planned(type: NoteType, fields: Record<string, string>) {
  return type.templates.flatMap((template) => {
    const text = fields[template.front] ?? "";
    const numbers =
      type.kind === "cloze" ? clozes(text) : text.trim() === "" ? [] : [0];
    return numbers.map((ord) => ({ template_id: template.id, ord }));
  });
}

function problem(
  status: number,
  code: string,
  errors?: Schemas["FieldError"][],
): FakeAnswer {
  return {
    status,
    body: {
      type: "about:blank",
      title: code,
      status,
      code,
      ...(errors === undefined ? {} : { errors }),
    },
  };
}

function issue(
  code: string,
  msg: string,
  ...loc: (string | number)[]
): FakeAnswer {
  return problem(422, code, [{ loc, msg, type: code }]);
}

function record(value: unknown): Record<string, unknown> {
  return (value ?? {}) as Record<string, unknown>;
}

function summary(item: Note): Schemas["NoteSummary"] {
  const { cards, fields, ...rest } = item;
  void cards;
  return { ...rest, sort_field: Object.values(fields)[0] ?? "" };
}

function limitFault(query: string): number | undefined {
  if ([...query].length > 500) {
    return 500;
  }
  const seen = new Set<string>();
  for (const { 0: word, index } of query.matchAll(/\S+/g)) {
    seen.add(word);
    if (seen.size > 20) {
      return [...query.slice(0, index)].length;
    }
  }
  return undefined;
}

function searchFault(query: string): FakeAnswer | undefined {
  const past = limitFault(query);
  if (past !== undefined) {
    return issue("invalid_search", `error at character ${past}`, "query", "q");
  }
  const quote = query.indexOf('"');
  if (quote >= 0 && query.split('"').length % 2 === 0) {
    return issue("invalid_search", `error at character ${quote}`, "query", "q");
  }
  const unknown = query.indexOf("is:nuevo");
  return unknown < 0
    ? undefined
    : issue(
        "invalid_search",
        `error at character ${unknown + 3}`,
        "query",
        "q",
      );
}

function matches(item: Note, query: string): boolean {
  return query
    .split(/\s+/)
    .filter((word) => word !== "")
    .every((word) =>
      word.startsWith("tag:")
        ? item.tags.includes(word.slice(4))
        : summary(item).sort_field.includes(word.replaceAll('"', "")),
    );
}

function search(state: FakeState, params: URLSearchParams): FakeAnswer {
  const query = params.get("q") ?? "";
  if (state.searchRefusal !== undefined) {
    const status = state.searchRefusal === "conflict" ? 409 : 422;
    return problem(status, state.searchRefusal);
  }
  const fault = searchFault(query);
  if (fault !== undefined) {
    return fault;
  }
  const cursor = params.get("cursor");
  if (cursor !== null && !/^\d+$/.test(cursor)) {
    return problem(422, "invalid_cursor");
  }
  const found = state.notes.filter((item) => matches(item, query));
  const from = Number(cursor ?? 0);
  const limit = Number(params.get("limit") ?? DEFAULT_PAGE);
  const to = from + Math.min(state.pageSize, limit);
  return {
    status: 200,
    body: {
      items: found.slice(from, to).map(summary),
      next_cursor: to < found.length ? String(to) : null,
    },
  };
}

function cleanTags(sent: string[]): string[] | FakeAnswer {
  const wrong = sent.findIndex((tag) => tag.length < 1 || tag.length > 100);
  if (wrong >= 0) {
    return issue("invalid_tag", "must be 1 to 100", "body", "tags", wrong);
  }
  const tags = [
    ...new Set(sent.map((tag) => tag.normalize("NFC").toLowerCase())),
  ];
  return tags.length > MOST_TAGS ? problem(422, "too_many_tags") : tags;
}

function readFields(
  type: NoteType,
  sent: Record<string, unknown>,
  isComplete: boolean,
): Record<string, string> | FakeAnswer {
  const names = type.fields.map(({ name }) => name);
  const keys = Object.keys(sent);
  if (
    keys.some((key) => !names.includes(key)) ||
    (isComplete && keys.length !== names.length)
  ) {
    return problem(422, "note_fields_mismatch");
  }
  const long = keys.find((key) => String(sent[key]).length > LONGEST_FIELD);
  return long === undefined
    ? (sent as Record<string, string>)
    : issue("field_too_long", "over 20000", "body", "fields", long);
}

function isAnswer(value: object): value is FakeAnswer {
  return "status" in value && typeof value.status === "number";
}

function isDuplicate(state: FakeState, changed: Note): boolean {
  const first = (item: Note) => summary(item).sort_field.trim();
  return state.notes.some(
    (item) =>
      item.id !== changed.id &&
      item.note_type_id === changed.note_type_id &&
      first(item) === first(changed),
  );
}

export function createNote(
  state: FakeState,
  deckId: string,
  body: unknown,
): FakeAnswer {
  if (!state.decks.some((item) => item.id === deckId)) {
    return problem(404, "deck_not_found");
  }
  const sent = record(body);
  const type = state.noteTypes.find((item) => item.id === sent.note_type);
  if (type === undefined) {
    return problem(404, "note_type_not_found");
  }
  const fields = readFields(type, record(sent.fields), true);
  if (isAnswer(fields)) {
    return fields;
  }
  const tags = cleanTags((sent.tags ?? []) as string[]);
  if (!Array.isArray(tags)) {
    return tags;
  }
  const ordered = type.fields.map(({ name }) => fields[name] ?? "");
  const created = note(state.notes.length + 100, type, ordered, deckId, {
    tags,
  });
  if (created.cards.length === 0) {
    return problem(422, "note_without_cards");
  }
  if (created.cards.length > MOST_CARDS) {
    return problem(422, "too_many_cards");
  }
  if (isDuplicate(state, created)) {
    return problem(409, "duplicate_note");
  }
  state.notes.push(created);
  return { status: 201, body: created };
}

function isStale(ifMatch: string | null, version: number): boolean {
  return ifMatch !== "*" && ifMatch !== `"${version}"`;
}

function changeNote(
  state: FakeState,
  found: Note,
  { ifMatch, body }: FakeRequest,
): FakeAnswer {
  if (isStale(ifMatch, found.version)) {
    return problem(412, "precondition_failed");
  }
  const type = state.noteTypes.find((item) => item.id === found.note_type_id)!;
  const sent = record(body);
  const fields = readFields(type, record(sent.fields), false);
  if (isAnswer(fields)) {
    return fields;
  }
  const tags =
    sent.tags === undefined ? found.tags : cleanTags(sent.tags as string[]);
  if (!Array.isArray(tags)) {
    return tags;
  }
  const changed = { ...found, fields: { ...found.fields, ...fields }, tags };
  const wanted = planned(type, changed.fields);
  const isKept = (one: Card) =>
    wanted.some(
      (plan) => plan.template_id === one.template_id && plan.ord === one.ord,
    );
  const emptied = found.cards.filter((one) => !isKept(one));
  if (wanted.length === 0) {
    return problem(422, "note_without_cards");
  }
  const confirmed = Array.isArray(sent.delete_cards) ? sent.delete_cards : [];
  if (emptied.some(({ id }) => !confirmed.includes(id))) {
    return problem(
      422,
      "edit_empties_card",
      emptied.map((one) => ({
        loc: ["cards", one.id],
        msg: "the card would be left without front",
        type: "edit_empties_card",
      })),
    );
  }
  if (isDuplicate(state, changed)) {
    return problem(409, "duplicate_note");
  }
  const added = wanted
    .filter(
      (plan) =>
        !found.cards.some(
          (one) => one.template_id === plan.template_id && one.ord === plan.ord,
        ),
    )
    .map((plan, index) =>
      card(
        900 + found.cards.length + index,
        found.id,
        found.cards[0]!.deck_id,
        plan.template_id,
        { ord: plan.ord },
      ),
    );
  Object.assign(found, changed, {
    cards: [...found.cards.filter(isKept), ...added],
    version: found.version + 1,
  });
  return { status: 200, body: found };
}

export function notes(
  state: FakeState,
  request: FakeRequest,
  [wanted]: string[],
): FakeAnswer {
  if (wanted === undefined) {
    return search(state, request.search);
  }
  const found = state.notes.find((item) => item.id === wanted);
  if (found === undefined) {
    return problem(404, "note_not_found");
  }
  if (request.method === "PATCH") {
    return changeNote(state, found, request);
  }
  if (request.method === "DELETE") {
    state.notes = state.notes.filter((item) => item !== found);
    return { status: 204 };
  }
  return { status: 200, body: found };
}

export function cards(
  state: FakeState,
  { ifMatch, body }: FakeRequest,
  [wanted]: string[],
): FakeAnswer {
  const found = state.notes
    .flatMap((item) => item.cards)
    .find((item) => item.id === wanted);
  if (found === undefined) {
    return problem(404, "card_not_found");
  }
  if (isStale(ifMatch, found.version)) {
    return problem(412, "precondition_failed");
  }
  const sent = record(body) as Schemas["CardUpdate"];
  if (sent.deck_id !== undefined) {
    if (!state.decks.some((item) => item.id === sent.deck_id)) {
      return problem(404, "deck_not_found");
    }
    found.deck_id = sent.deck_id;
  }
  if (sent.reset) {
    Object.assign(found, {
      state: "new",
      due: null,
      interval_days: 0,
      reps: 0,
      lapses: 0,
      last_review: null,
      buried: false,
      buried_until: null,
    });
  }
  if (sent.suspended !== undefined) {
    found.suspended = sent.suspended;
  }
  if (sent.buried !== undefined) {
    found.buried = sent.buried;
    found.buried_until = sent.buried ? "2999-01-01" : null;
  }
  found.version += 1;
  return { status: 200, body: found };
}

export function types(
  state: FakeState,
  request: FakeRequest,
  [wanted]: string[],
): FakeAnswer {
  if (wanted === undefined) {
    return {
      status: 200,
      body: {
        items: state.noteTypes.map(({ css, templates, ...rest }) => {
          void css;
          void templates;
          return rest;
        }),
        next_cursor: null,
      },
    };
  }
  const found = state.noteTypes.find((item) => item.id === wanted);
  return found === undefined
    ? problem(404, "note_type_not_found")
    : { status: 200, body: found };
}
