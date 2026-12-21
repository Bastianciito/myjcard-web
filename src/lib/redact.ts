export const REDACTED = "[REDACTED]";
export const TRUNCATED = "[TRUNCATED]";
export const CIRCULAR = "[Circular]";
export const UNREADABLE = "[Unreadable]";
export const MAX_REDACTION_DEPTH = 8;

const SENSITIVE_KEYS = new Set(["pat", "auth", "sid", "fields", "note_fields"]);

const SENSITIVE_KEY_PARTS = [
  "authorization",
  "cookie",
  "password",
  "passwd",
  "passphrase",
  "secret",
  "token",
  "session",
  "api_key",
  "apikey",
  "credential",
  "private_key",
  "privatekey",
  "csrf",
  "bearer",
  "jwt",
];

type Fields = Record<string, unknown>;

type Walk = { depth: number; ancestors: WeakSet<object> };

function normalisedKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .replaceAll("-", "_");
}

export function isSensitiveKey(key: string): boolean {
  const normalised = normalisedKey(key);
  return (
    SENSITIVE_KEYS.has(normalised) ||
    SENSITIVE_KEY_PARTS.some((part) => normalised.includes(part))
  );
}

function read(read: () => unknown): unknown {
  try {
    return read();
  } catch {
    return UNREADABLE;
  }
}

function hasToJson(value: object): value is { toJSON: () => unknown } {
  return (
    typeof read(() => (value as { toJSON?: unknown }).toJSON) === "function"
  );
}

function errorFields(error: Error): [string, unknown][] {
  const fields: [string, unknown][] = [
    ["type", read(() => error.name)],
    ["message", read(() => error.message)],
    ["stack", read(() => error.stack)],
  ];
  return "cause" in error
    ? [...fields, ["cause", read(() => error.cause)]]
    : fields;
}

function entries(value: object): [string, unknown][] {
  const own = Object.keys(value).map((key): [string, unknown] => [
    key,
    read(() => (value as Fields)[key]),
  ]);
  return value instanceof Error ? [...errorFields(value), ...own] : own;
}

function redactObject(value: object, walk: Walk): Fields {
  const result: Fields = Object.create(null) as Fields;
  const next = { depth: walk.depth + 1, ancestors: walk.ancestors };
  for (const [key, field] of entries(value)) {
    result[key] = isSensitiveKey(key) ? REDACTED : redactValue(field, next);
  }
  return result;
}

function redactValue(value: unknown, walk: Walk): unknown {
  if (typeof value !== "object" || value === null) {
    return value;
  }
  if (walk.ancestors.has(value)) {
    return CIRCULAR;
  }
  if (walk.depth >= MAX_REDACTION_DEPTH) {
    return TRUNCATED;
  }
  if (!(value instanceof Error) && hasToJson(value)) {
    return redactValue(
      read(() => value.toJSON()),
      {
        depth: walk.depth + 1,
        ancestors: walk.ancestors,
      },
    );
  }
  walk.ancestors.add(value);
  try {
    return Array.isArray(value)
      ? value.map((item: unknown) =>
          redactValue(item, {
            depth: walk.depth + 1,
            ancestors: walk.ancestors,
          }),
        )
      : redactObject(value, walk);
  } finally {
    walk.ancestors.delete(value);
  }
}

export function redactFields(fields: object): Fields {
  const redacted = redactValue(fields, { depth: 0, ancestors: new WeakSet() });
  return typeof redacted === "object" &&
    redacted !== null &&
    !Array.isArray(redacted)
    ? (redacted as Fields)
    : { value: redacted };
}

export function redactLine(line: string): string {
  try {
    return `${JSON.stringify(redactFields(JSON.parse(line) as object))}\n`;
  } catch {
    return `${JSON.stringify({ event: "log.redaction_failed" })}\n`;
  }
}
