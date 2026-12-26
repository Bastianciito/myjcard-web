import type { components } from "../../src/lib/api/schema";

type Schemas = components["schemas"];
type Deck = Schemas["DeckDetail"];
type Preset = Schemas["PresetDetail"];
type Counts = Omit<Schemas["DeckStats"], never>;

export type FakeRequest = {
  method: string;
  path: string;
  search: URLSearchParams;
  ifMatch: string | null;
  body: unknown;
};

export type FakeAnswer = { status: number; body?: unknown };

export type FakeState = {
  decks: Deck[];
  presets: Preset[];
  counts: Record<string, Counts>;
  withCards: string[];
  pageSize: number;
  isExpired: boolean;
};

const CREATED_AT = "2026-12-01T12:00:00Z";

export function uuid(number: number): string {
  return `0190a000-0000-7000-8000-${String(number).padStart(12, "0")}`;
}

export const DEFAULT_PRESET_ID = uuid(900);

export function presetOptions(
  changes: Partial<Schemas["PresetOptions"]> = {},
): Schemas["PresetOptions"] {
  return {
    new_per_day: 20,
    reviews_per_day: 200,
    learning_steps: [60, 600],
    relearning_steps: [600],
    maximum_interval: 36500,
    enable_fuzz: true,
    bury_new: false,
    bury_review: false,
    bury_interday: false,
    leech_threshold: 8,
    leech_action: "tag_only",
    autoplay_audio: true,
    new_order: "sequential",
    new_review_mix: "mix",
    ...changes,
  };
}

export function preset(changes: Partial<Preset> = {}): Preset {
  return {
    id: DEFAULT_PRESET_ID,
    name: "Predeterminado",
    algorithm: "fsrs",
    desired_retention: 0.9,
    options: presetOptions(),
    fsrs_params: null,
    is_default: true,
    version: 1,
    created_at: CREATED_AT,
    ...changes,
  };
}

export function deck(
  number: number,
  name: string,
  changes: Partial<Deck> = {},
): Deck {
  return {
    id: uuid(number),
    name,
    parent_id: null,
    preset_id: DEFAULT_PRESET_ID,
    version: 1,
    created_at: CREATED_AT,
    ...changes,
  };
}

export function emptyState(changes: Partial<FakeState> = {}): FakeState {
  return {
    decks: [],
    presets: [preset()],
    counts: {},
    withCards: [],
    pageSize: 200,
    isExpired: false,
    ...changes,
  };
}

export function sampleState(): FakeState {
  return emptyState({
    decks: [
      deck(1, "Japonés"),
      deck(2, "Vocabulario", { parent_id: uuid(1) }),
      deck(3, "Kanji", { parent_id: uuid(1) }),
      deck(4, "Inglés"),
    ],
    presets: [
      preset(),
      preset({
        id: uuid(901),
        name: "Intensivo",
        is_default: false,
        options: presetOptions({ new_per_day: 40 }),
      }),
    ],
    counts: {
      [uuid(1)]: { new: 12, learning: 3, review: 40 },
      [uuid(2)]: { new: 8, learning: 1, review: 25 },
    },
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

function invalid(...loc: (string | number)[]): FakeAnswer {
  return problem(422, "validation_error", [
    { loc: ["body", ...loc], msg: "Input is not valid", type: "value_error" },
  ]);
}

function record(value: unknown): Record<string, unknown> {
  return (value ?? {}) as Record<string, unknown>;
}

function paged<Item>(state: FakeState, items: Item[], search: URLSearchParams) {
  const from = Number(search.get("cursor") ?? 0);
  const to = from + state.pageSize;
  return {
    status: 200,
    body: {
      items: items.slice(from, to),
      next_cursor: to < items.length ? String(to) : null,
    },
  };
}

function isStale(ifMatch: string | null, version: number): boolean {
  return ifMatch !== "*" && ifMatch !== `"${version}"`;
}

function subtree(state: FakeState, id: string): string[] {
  return [
    id,
    ...state.decks
      .filter((item) => item.parent_id === id)
      .flatMap((item) => subtree(state, item.id)),
  ];
}

function isNameTaken(state: FakeState, changed: Deck): boolean {
  return state.decks.some(
    (item) =>
      item.id !== changed.id &&
      item.parent_id === changed.parent_id &&
      item.name.toLowerCase() === changed.name.toLowerCase(),
  );
}

function createDeck(state: FakeState, body: unknown): FakeAnswer {
  const sent = record(body) as Schemas["DeckCreate"];
  const created = deck(state.decks.length + 100, sent.name.trim(), {
    parent_id: sent.parent_id ?? null,
  });
  if (created.name === "") {
    return invalid("name");
  }
  if (isNameTaken(state, created)) {
    return problem(409, "deck_name_taken");
  }
  state.decks.push(created);
  return { status: 201, body: created };
}

function changeDeck(
  state: FakeState,
  found: Deck,
  { ifMatch, body }: FakeRequest,
): FakeAnswer {
  if (isStale(ifMatch, found.version)) {
    return problem(412, "precondition_failed");
  }
  const changed = { ...found, ...(record(body) as Partial<Deck>) };
  if (changed.name.trim() === "") {
    return invalid("name");
  }
  if (
    changed.parent_id !== null &&
    subtree(state, found.id).includes(changed.parent_id)
  ) {
    return problem(422, "deck_cycle");
  }
  if (isNameTaken(state, changed)) {
    return problem(409, "deck_name_taken");
  }
  Object.assign(found, changed, { version: found.version + 1 });
  return { status: 200, body: found };
}

function deleteDeck(state: FakeState, found: Deck): FakeAnswer {
  const gone = subtree(state, found.id);
  if (gone.some((id) => state.withCards.includes(id))) {
    return problem(409, "deck_not_empty");
  }
  state.decks = state.decks.filter((item) => !gone.includes(item.id));
  return { status: 204 };
}

function countsOf(state: FakeState, id: string): Counts {
  return state.counts[id] ?? { new: 0, learning: 0, review: 0 };
}

function decks(
  state: FakeState,
  request: FakeRequest,
  [id, part]: string[],
): FakeAnswer {
  if (id === undefined) {
    return request.method === "GET"
      ? paged(state, state.decks, request.search)
      : createDeck(state, request.body);
  }
  if (id === "stats") {
    return {
      status: 200,
      body: {
        items: state.decks.map((item) => ({
          deck_id: item.id,
          ...countsOf(state, item.id),
        })),
      },
    };
  }
  const found = state.decks.find((item) => item.id === id);
  if (found === undefined) {
    return problem(404, "deck_not_found");
  }
  if (part === "stats") {
    return { status: 200, body: countsOf(state, id) };
  }
  if (request.method === "PATCH") {
    return changeDeck(state, found, request);
  }
  return request.method === "DELETE"
    ? deleteDeck(state, found)
    : { status: 200, body: found };
}

const RANGES: Record<string, [number, number]> = {
  new_per_day: [0, 9999],
  reviews_per_day: [0, 9999],
  maximum_interval: [1, 36500],
  leech_threshold: [1, 9999],
};

function presetFault(body: Record<string, unknown>): FakeAnswer | undefined {
  const options = record(body.options);
  for (const [name, [lowest, highest]] of Object.entries(RANGES)) {
    const value = options[name] as number | undefined;
    if (value !== undefined && (value < lowest || value > highest)) {
      return invalid("options", name);
    }
  }
  for (const name of ["learning_steps", "relearning_steps"]) {
    const steps = (options[name] ?? []) as number[];
    const position = steps.findIndex((step) => step < 1 || step > 31536000);
    if (position >= 0) {
      return invalid("options", name, position);
    }
  }
  const retention = body.desired_retention as number | undefined;
  if (retention !== undefined && (retention < 0.7 || retention > 0.99)) {
    return invalid("desired_retention");
  }
  const weights = body.fsrs_params as number[] | null | undefined;
  return weights && weights.length !== 21 ? invalid("fsrs_params") : undefined;
}

function savePreset(
  state: FakeState,
  target: Preset,
  body: Record<string, unknown>,
): FakeAnswer {
  const fault = presetFault(body);
  if (fault !== undefined) {
    return fault;
  }
  const changed: Preset = {
    ...target,
    ...(body as Partial<Preset>),
    options: { ...target.options, ...record(body.options) },
  };
  const isTaken = state.presets.some(
    (item) =>
      item.id !== target.id &&
      item.name.toLowerCase() === changed.name.toLowerCase(),
  );
  if (isTaken) {
    return problem(409, "preset_name_taken");
  }
  Object.assign(target, changed);
  return { status: 200, body: target };
}

function presets(
  state: FakeState,
  request: FakeRequest,
  [id]: string[],
): FakeAnswer {
  if (id === undefined) {
    if (request.method === "GET") {
      return paged(state, state.presets, request.search);
    }
    const created = preset({
      id: uuid(state.presets.length + 950),
      is_default: false,
      name: "",
    });
    const answer = savePreset(state, created, record(request.body));
    if (answer.status !== 200) {
      return answer;
    }
    state.presets.push(created);
    return { status: 201, body: created };
  }
  const found = state.presets.find((item) => item.id === id);
  if (found === undefined) {
    return problem(404, "preset_not_found");
  }
  if (request.method === "PATCH") {
    if (isStale(request.ifMatch, found.version)) {
      return problem(412, "precondition_failed");
    }
    const answer = savePreset(state, found, record(request.body));
    if (answer.status === 200) {
      found.version += 1;
    }
    return answer;
  }
  if (found.is_default) {
    return problem(409, "default_preset");
  }
  if (state.decks.some((item) => item.preset_id === id)) {
    return problem(409, "preset_in_use");
  }
  state.presets = state.presets.filter((item) => item.id !== id);
  return { status: 204 };
}

const USER = {
  user: {
    id: uuid(999),
    username: "ana",
    timezone: "America/Santiago",
    day_start_hour: 4,
  },
  scopes: [],
  csrf_token: "csrf",
};

export function answer(state: FakeState, request: FakeRequest): FakeAnswer {
  if (state.isExpired) {
    return problem(401, "unauthorized");
  }
  const [, , , resource, ...rest] = request.path.split("/");
  if (resource === "auth") {
    return rest[0] === "me" ? { status: 200, body: USER } : { status: 204 };
  }
  if (resource === "decks") {
    return decks(state, request, rest);
  }
  if (resource === "presets") {
    return presets(state, request, rest);
  }
  return problem(404, "not_found");
}
