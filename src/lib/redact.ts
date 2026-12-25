import { isPrincipalText, Principal } from "@/lib/principal";
import { SERVICE_NAME } from "@/lib/service";

export const REDACTED = "[REDACTED]";
export const TRUNCATED = "[TRUNCATED]";
export const CIRCULAR = "[Circular]";
export const UNREADABLE = "[Unreadable]";
export const MAX_REDACTION_DEPTH = 8;
export const REDACTION_FAILED_EVENT = "log.redaction_failed";

export const SENSITIVE_KEYS: ReadonlySet<string> = new Set([
  "pat",
  "auth",
  "sid",
  "fields",
  "notefields",
]);

export const SENSITIVE_KEY_PARTS: readonly string[] = Object.freeze([
  "authorization",
  "cookie",
  "password",
  "passwd",
  "pwd",
  "passphrase",
  "secret",
  "token",
  "apikey",
  "accesskey",
  "authkey",
  "xauth",
  "session",
  "credential",
  "privatekey",
  "csrf",
  "bearer",
  "jwt",
  "inputvalue",
]);

type Fields = Record<string, unknown>;

const PRINCIPAL_KEY = "principal";

export function principalText(value: unknown): string {
  return value instanceof Principal ? value.toString() : REDACTED;
}

type Walk = { depth: number; ancestors: WeakSet<object> };

function compactKey(key: string): string {
  return key.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

export function isSensitiveKey(key: string): boolean {
  const compact = compactKey(key);
  return (
    SENSITIVE_KEYS.has(compact) ||
    SENSITIVE_KEY_PARTS.some((part) => compact.includes(part))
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

function errorType(error: Error): unknown {
  const constructor = read(() => error.constructor);
  return typeof constructor === "function"
    ? read(() => constructor.name)
    : read(() => error.name);
}

function errorFields(error: Error): [string, unknown][] {
  const cause: [string, unknown][] =
    read(() => "cause" in error) === true
      ? [["cause", read(() => error.cause)]]
      : [];
  const aggregated = read(() => (error as { errors?: unknown }).errors);
  const aggregateErrors: [string, unknown][] =
    read(() => Array.isArray(aggregated)) === true
      ? [["aggregateErrors", aggregated]]
      : [];
  return [
    ["message", read(() => error.message)],
    ["stack", read(() => error.stack)],
    ...cause,
    ...aggregateErrors,
    ["type", errorType(error)],
  ];
}

function entries(value: object): [string, unknown][] {
  const own = Object.keys(value).map((key): [string, unknown] => [
    key,
    read(() => (value as Fields)[key]),
  ]);
  return value instanceof Error ? [...own, ...errorFields(value)] : own;
}

function redactObject(value: object, next: Walk): Fields {
  const result: Fields = Object.create(null) as Fields;
  for (const [key, field] of entries(value)) {
    result[key] =
      isSensitiveKey(key) || compactKey(key) === PRINCIPAL_KEY
        ? REDACTED
        : redactValue(field, next);
  }
  return result;
}

function redactReference(value: object, walk: Walk): unknown {
  const next = { depth: walk.depth + 1, ancestors: walk.ancestors };
  if (!(value instanceof Error) && hasToJson(value)) {
    return redactValue(
      read(() => value.toJSON()),
      next,
    );
  }
  walk.ancestors.add(value);
  try {
    return Array.isArray(value)
      ? value.map((item: unknown) => redactValue(item, next))
      : redactObject(value, next);
  } finally {
    walk.ancestors.delete(value);
  }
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
  return read(() => redactReference(value, walk));
}

function redactRoot(
  fields: object,
  isTrustedPrincipal: (value: unknown) => boolean,
): Fields {
  const redacted = redactValue(fields, { depth: 0, ancestors: new WeakSet() });
  if (
    typeof redacted !== "object" ||
    redacted === null ||
    Array.isArray(redacted)
  ) {
    return { value: redacted };
  }
  const result = redacted as Fields;
  const principal = read(() => (fields as Fields)[PRINCIPAL_KEY]);
  if (Object.hasOwn(result, PRINCIPAL_KEY) && isTrustedPrincipal(principal)) {
    result[PRINCIPAL_KEY] = principal;
  }
  return result;
}

export function redactFields(fields: object): Fields {
  return redactRoot(fields, (value) => value instanceof Principal);
}

function redactionFailedLine(): Fields {
  return {
    ts: new Date().toISOString(),
    level: "error",
    service: SERVICE_NAME,
    event: REDACTION_FAILED_EVENT,
  };
}

export function redactLine(line: string): string {
  try {
    return `${JSON.stringify(redactRoot(JSON.parse(line) as object, isPrincipalText))}\n`;
  } catch {
    return `${JSON.stringify(redactionFailedLine())}\n`;
  }
}
