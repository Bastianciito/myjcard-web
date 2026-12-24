import type {
  ReadableSpan,
  SpanProcessor,
} from "@opentelemetry/sdk-trace-base";

import { apiInternalUrl, hasApiInternalUrl, type Env } from "@/lib/env";

type TracePropagation = {
  propagateContextUrls: RegExp[];
  dontPropagateContextUrls: RegExp[];
};

const EVERY_URL = /^/;

export function propagateOnlyToApi(env: Env): TracePropagation {
  if (!hasApiInternalUrl(env)) {
    return { propagateContextUrls: [], dontPropagateContextUrls: [EVERY_URL] };
  }
  const apiUrl = RegExp.escape(`${apiInternalUrl(env)}/`);
  return {
    propagateContextUrls: [new RegExp(`^${apiUrl}`)],
    dontPropagateContextUrls: [new RegExp(`^(?!${apiUrl})`)],
  };
}

type Attributes = ReadableSpan["attributes"];

type Writable<T> = { -readonly [Key in keyof T]: T[Key] };

const QUERY_ATTRIBUTE = "url.query";
const REASON_PHRASE = /^(Status: \d+) .*$/s;

function withoutQuery<T>(value: T): T | string {
  return typeof value === "string" ? value.replace(/\?.*$/s, "") : value;
}

function attributesWithoutQueries(attributes: Attributes): Attributes {
  return Object.fromEntries(
    Object.entries(attributes).map(([key, value]) => {
      if (key === QUERY_ATTRIBUTE) {
        return [key, ""];
      }
      return [
        key,
        Array.isArray(value) ? value.map(withoutQuery) : withoutQuery(value),
      ];
    }),
  ) as Attributes;
}

function redactSpan(span: Writable<ReadableSpan>): void {
  span.name = withoutQuery(span.name);
  span.attributes = attributesWithoutQueries(span.attributes);
  span.status = {
    ...span.status,
    message: withoutQuery(span.status.message)?.replace(REASON_PHRASE, "$1"),
  };
  span.events = span.events.map((event) => ({
    ...event,
    name: withoutQuery(event.name),
    attributes: attributesWithoutQueries(event.attributes ?? {}),
  }));
  span.links = span.links.map((link) => ({
    ...link,
    attributes: attributesWithoutQueries(link.attributes ?? {}),
  }));
}

export const redactingSpanProcessor: SpanProcessor = {
  onStart: () => undefined,
  onEnd: redactSpan,
  forceFlush: () => Promise.resolve(),
  shutdown: () => Promise.resolve(),
};
