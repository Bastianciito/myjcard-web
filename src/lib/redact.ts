export const REDACTED = "[REDACTED]";
export const TRUNCATED = "[TRUNCATED]";
export const MAX_REDACTION_DEPTH = 8;

const SENSITIVE_KEYS = new Set(["pat", "fields", "note_fields"]);

const SENSITIVE_KEY_PARTS = [
  "authorization",
  "cookie",
  "password",
  "passwd",
  "secret",
  "token",
  "session",
  "api_key",
  "apikey",
  "credential",
  "private_key",
];

type Fields = Record<string, unknown>;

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

function isPlainObject(value: unknown): value is Fields {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function redactValue(value: unknown, depth: number): unknown {
  if (!Array.isArray(value) && !isPlainObject(value)) {
    return value;
  }
  if (depth >= MAX_REDACTION_DEPTH) {
    return TRUNCATED;
  }
  if (Array.isArray(value)) {
    return value.map((item: unknown) => redactValue(item, depth + 1));
  }
  return redactObject(value, depth);
}

function redactObject(fields: Fields, depth: number): Fields {
  const result: Fields = {};
  for (const [key, value] of Object.entries(fields)) {
    result[key] = isSensitiveKey(key)
      ? REDACTED
      : redactValue(value, depth + 1);
  }
  return result;
}

export function redactFields(fields: Fields): Fields {
  return redactObject(fields, 0);
}
