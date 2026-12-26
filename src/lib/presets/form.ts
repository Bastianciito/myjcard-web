import type { Preset } from "@/lib/api/lists";
import type { FieldError } from "@/lib/api/outcome";
import type { components } from "@/lib/api/schema";

import { formatSteps, parseSteps, words } from "./steps";

type PresetUpdate = components["schemas"]["PresetUpdate"];
type PresetCreate = components["schemas"]["PresetCreate"];
type Options = components["schemas"]["PresetOptions"];

type TextKind = "name" | "integer" | "decimal" | "steps" | "weights";

export const FIELDS = [
  { field: "name", kind: "name" },
  { field: "new_per_day", kind: "integer" },
  { field: "reviews_per_day", kind: "integer" },
  { field: "learning_steps", kind: "steps" },
  { field: "relearning_steps", kind: "steps" },
  { field: "desired_retention", kind: "decimal" },
  { field: "maximum_interval", kind: "integer" },
  { field: "leech_threshold", kind: "integer" },
  { field: "leech_action", kind: "choice" },
  { field: "new_review_mix", kind: "choice" },
  { field: "enable_fuzz", kind: "flag" },
  { field: "bury_new", kind: "flag" },
  { field: "bury_review", kind: "flag" },
  { field: "bury_interday", kind: "flag" },
  { field: "autoplay_audio", kind: "flag" },
  { field: "fsrs_params", kind: "weights" },
] as const satisfies readonly {
  field: string;
  kind: TextKind | "choice" | "flag";
}[];

type Definition = (typeof FIELDS)[number];

export type FieldName = Definition["field"];

export const CHOICES = {
  leech_action: ["tag_only", "suspend"],
  new_review_mix: ["mix", "reviews_first", "new_first"],
} as const;

export type Draft = Record<FieldName, string | boolean>;

type OptionName = Exclude<
  FieldName,
  "name" | "desired_retention" | "fsrs_params"
>;

export type Values = {
  name: string;
  desired_retention: number;
  options: Pick<Options, OptionName>;
  fsrs_params: number[] | null;
};

export type Change = {
  field: FieldName;
  before: string | boolean;
  after: string | boolean;
  isKept: boolean;
};

export type ErrorFields = Partial<Record<FieldName, { position?: number }>>;

const NEW_PRESET: Draft = {
  name: "",
  new_per_day: "20",
  reviews_per_day: "200",
  learning_steps: "1m 10m",
  relearning_steps: "10m",
  desired_retention: "0,9",
  maximum_interval: "36500",
  leech_threshold: "8",
  leech_action: "tag_only",
  new_review_mix: "mix",
  enable_fuzz: true,
  bury_new: false,
  bury_review: false,
  bury_interday: false,
  autoplay_audio: true,
  fsrs_params: "",
};

const WHOLE_NUMBER = /^\d+$/;
const DECIMAL = /^-?\d+(?:[.,]\d+)?(?:e[+-]?\d+)?$/i;
const BRACKETS = /[[\]]/g;

export function newDraft(): Draft {
  return { ...NEW_PRESET };
}

export function draftOf(preset: Preset): Draft {
  const { options } = preset;
  return {
    name: preset.name,
    new_per_day: String(options.new_per_day),
    reviews_per_day: String(options.reviews_per_day),
    learning_steps: formatSteps(options.learning_steps),
    relearning_steps: formatSteps(options.relearning_steps),
    desired_retention: String(preset.desired_retention).replace(".", ","),
    maximum_interval: String(options.maximum_interval),
    leech_threshold: String(options.leech_threshold),
    leech_action: options.leech_action,
    new_review_mix: options.new_review_mix,
    enable_fuzz: options.enable_fuzz,
    bury_new: options.bury_new,
    bury_review: options.bury_review,
    bury_interday: options.bury_interday,
    autoplay_audio: options.autoplay_audio,
    fsrs_params: preset.fsrs_params?.join(" ") ?? "",
  };
}

function parseWholeNumber(text: string): number | undefined {
  const trimmed = text.trim();
  const value = WHOLE_NUMBER.test(trimmed) ? Number(trimmed) : NaN;
  return Number.isSafeInteger(value) ? value : undefined;
}

function parseDecimal(text: string): number | undefined {
  const trimmed = text.trim();
  const value = DECIMAL.test(trimmed) ? Number(trimmed.replace(",", ".")) : NaN;
  return Number.isFinite(value) ? value : undefined;
}

function parseWeights(text: string): number[] | null | undefined {
  const parts = words(text.replace(BRACKETS, " "));
  if (parts.length === 0) {
    return null;
  }
  const weights = parts.map((part) =>
    part.includes(",") ? undefined : parseDecimal(part),
  );
  return weights.includes(undefined) ? undefined : (weights as number[]);
}

function parse(kind: Definition["kind"], value: string | boolean): unknown {
  const text = String(value);
  switch (kind) {
    case "integer":
      return parseWholeNumber(text);
    case "decimal":
      return parseDecimal(text);
    case "steps":
      return parseSteps(text);
    case "weights":
      return parseWeights(text);
    case "flag":
      return value === true;
    default:
      return text;
  }
}

export function readDraft(draft: Draft): {
  values?: Values;
  unreadable: FieldName[];
} {
  const parsed = FIELDS.map(({ field, kind }) => ({
    field,
    value: parse(kind, draft[field]),
  }));
  const unreadable = parsed
    .filter(({ value }) => value === undefined)
    .map(({ field }) => field);
  if (unreadable.length > 0) {
    return { unreadable };
  }
  const { name, desired_retention, fsrs_params, ...options } =
    Object.fromEntries(parsed.map(({ field, value }) => [field, value]));
  return {
    values: { name, desired_retention, fsrs_params, options } as Values,
    unreadable,
  };
}

export function createBody(values: Values): PresetCreate {
  const { fsrs_params, ...rest } = values;
  return fsrs_params === null ? rest : { ...rest, fsrs_params };
}

function isSame(one: unknown, other: unknown): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

export function updateBody(
  base: Preset,
  values: Values,
): PresetUpdate | undefined {
  const options = Object.fromEntries(
    Object.entries(values.options).filter(
      ([name, value]) => !isSame(value, base.options[name as keyof Options]),
    ),
  );
  const body: PresetUpdate = {};
  if (values.name !== base.name) {
    body.name = values.name;
  }
  if (values.desired_retention !== base.desired_retention) {
    body.desired_retention = values.desired_retention;
  }
  if (!isSame(values.fsrs_params, base.fsrs_params)) {
    body.fsrs_params = values.fsrs_params;
  }
  if (Object.keys(options).length > 0) {
    body.options = options;
  }
  return Object.keys(body).length > 0 ? body : undefined;
}

export function mergeChanged(
  base: Preset,
  fresh: Preset,
  draft: Draft,
): { draft: Draft; changes: Change[] } {
  const before = draftOf(base);
  const after = draftOf(fresh);
  const merged = { ...draft };
  const changes: Change[] = [];
  for (const { field } of FIELDS) {
    if (before[field] === after[field]) {
      continue;
    }
    const isKept = draft[field] !== before[field];
    if (!isKept) {
      merged[field] = after[field];
    }
    changes.push({
      field,
      before: before[field],
      after: after[field],
      isKept: isKept && draft[field] !== after[field],
    });
  }
  return { draft: merged, changes };
}

function isFieldName(value: unknown): value is FieldName {
  return FIELDS.some(({ field }) => field === value);
}

export function errorFields(errors: FieldError[]): ErrorFields {
  const fields: ErrorFields = {};
  for (const { loc } of errors) {
    const [source, first, second, third] = loc;
    const isOption = first === "options";
    const name = isOption ? second : first;
    const position = isOption ? third : second;
    if (source === "body" && isFieldName(name)) {
      fields[name] =
        typeof position === "number" ? { position: position + 1 } : {};
    }
  }
  return fields;
}
