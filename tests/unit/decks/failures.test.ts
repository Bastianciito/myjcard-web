import { describe, expect, it } from "vitest";

import { failureText } from "@/lib/failures";
import { messages } from "@/messages/es";

const { problems } = messages;

describe("WP-110 AC6 every failure has a text in Spanish", () => {
  it.each([
    [409, "deck_name_taken", problems.deck_name_taken],
    [409, "conflict", problems.conflict],
    [422, "validation_error", problems.validation_error],
    [0, "offline", problems.offline],
    [401, "unknown", problems.unauthorized],
    [500, "internal_error", problems.server],
    [503, "toString", problems.server],
    [418, "constructor", problems.other],
  ])("wp110_ac6_%d_%s", (status, code, text) => {
    expect(failureText({ status, code, errors: [] })).toBe(text);
  });
});
