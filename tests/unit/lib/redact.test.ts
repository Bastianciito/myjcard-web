import { describe, expect, it } from "vitest";

import {
  REDACTED,
  UNREADABLE,
  isSensitiveKey,
  redactFields,
  redactLine,
} from "@/lib/redact";

describe("AC7 redaction helpers", () => {
  it("ac7_redact_line_redacts_a_serialised_log_line", () => {
    expect(redactLine('{"event":"x","Cookie":"a","n":1}\n')).toBe(
      `{"event":"x","Cookie":"${REDACTED}","n":1}\n`,
    );
  });

  it("ac7_redact_line_never_passes_through_an_unparseable_line", () => {
    expect(redactLine("token=LEAK not json\n")).toBe(
      '{"event":"log.redaction_failed"}\n',
    );
  });

  it("ac7_redact_fields_wraps_a_non_object_result", () => {
    expect(redactFields({ toJSON: () => "plain" })).toEqual({ value: "plain" });
  });

  it("ac7_error_with_unreadable_message_is_still_logged", () => {
    const error = new Error("boom");
    Object.defineProperty(error, "message", {
      get(): never {
        throw new Error("nope");
      },
    });
    expect(redactFields({ err: error }).err).toMatchObject({
      type: "Error",
      message: UNREADABLE,
    });
  });

  it.each(["study_session_id", "tokens_used", "session_count"])(
    "ac7_over_redaction_is_accepted_as_fail_safe %s",
    (key) => {
      expect(isSensitiveKey(key)).toBe(true);
    },
  );

  it.each([
    "rating",
    "interval_days",
    "path",
    "route",
    "status",
    "note_id",
    "authored_by",
  ])("ac7_ordinary_keys_are_kept %s", (key) => {
    expect(isSensitiveKey(key)).toBe(false);
  });
});
