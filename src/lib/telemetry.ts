import type {
  ReadableSpan,
  SpanProcessor,
} from "@opentelemetry/sdk-trace-base";

type Attributes = ReadableSpan["attributes"];

type Writable<T> = { -readonly [Key in keyof T]: T[Key] };

const QUERY_ATTRIBUTE = "url.query";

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

function removeQueries(span: Writable<ReadableSpan>): void {
  span.name = withoutQuery(span.name);
  span.attributes = attributesWithoutQueries(span.attributes);
  span.status = {
    ...span.status,
    message: withoutQuery(span.status.message),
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

export const queryRemovingSpanProcessor: SpanProcessor = {
  onStart: () => undefined,
  onEnd: removeQueries,
  forceFlush: () => Promise.resolve(),
  shutdown: () => Promise.resolve(),
};
