import { Writable } from "node:stream";

import { describe, expect, it } from "vitest";

import { createLogger, REDACTED } from "@/lib/logger";
import { Principal } from "@/lib/principal";
import { principalText, redactFields, redactLine } from "@/lib/redact";

const USER_ID = "0193f6c2-0000-7000-8000-000000000001";
const USER = `user:${USER_ID}`;

function capture() {
  const lines: Record<string, unknown>[] = [];
  const destination = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      lines.push(JSON.parse(chunk.toString("utf8")));
      callback();
    },
  });
  return { logger: createLogger({ env: {}, destination }), lines };
}

describe("WP-008 the principal in the web logs", () => {
  it("wp008_the_principal_is_written_as_in_the_spec", () => {
    expect(String(new Principal(USER_ID))).toBe(USER);
    expect(String(new Principal(USER_ID, "7Hq2"))).toBe(`${USER}|pat:7Hq2`);
  });

  it.each([
    ["ana", undefined],
    [`${USER_ID}|pat:x`, undefined],
    [USER_ID, ""],
    [USER_ID, "7Hq2\n"],
    [USER_ID, "mjc_pat_7Hq2"],
    [USER_ID, "x".repeat(23)],
  ])(
    "wp008_the_principal_refuses_what_is_no_public_id_without_quoting_it %j %j",
    (user, token) => {
      expect(() => new Principal(user, token)).toThrow(
        /^a principal needs a user id and a public token id$/,
      );
    },
  );

  it("wp008_a_built_principal_keeps_the_public_id_of_the_token", () => {
    const { logger, lines } = capture();
    const principal = new Principal(USER_ID, "7Hq2");
    logger.info({ principal }, "auth.checked");
    logger.child({ principal }).info("auth.checked");
    expect(lines.map((line) => line.principal)).toEqual([
      `${USER}|pat:7Hq2`,
      `${USER}|pat:7Hq2`,
    ]);
  });

  it("wp008_a_secret_in_any_other_field_is_still_masked", () => {
    const { logger, lines } = capture();
    logger.info(
      {
        principal: new Principal(USER_ID, "7Hq2"),
        pat: "LEAK",
        csrf_token: "LEAK",
        extra: { pat: "LEAK", principal: `${USER}|pat:LEAK` },
      },
      "auth.checked",
    );
    expect(JSON.stringify(lines)).not.toContain("LEAK");
    expect(lines[0]?.principal).toBe(`${USER}|pat:7Hq2`);
  });

  it.each(["Principal", "PRINCIPAL", "princi-pal", "prin_cipal", "principal "])(
    "wp008_another_spelling_is_masked_even_when_built %j",
    (key) => {
      const { logger, lines } = capture();
      logger.info({ [key]: `${USER}|pat:LEAK` }, "auth.checked");
      logger.info({ [key]: new Principal(USER_ID, "LEAK") }, "auth.checked");
      logger.child({ [key]: `${USER}|pat:LEAK` }).info("auth.checked");
      expect(lines.map((line) => line[key])).toEqual([
        REDACTED,
        REDACTED,
        REDACTED,
      ]);
    },
  );

  it("wp008_each_layer_masks_a_principal_that_is_only_text", () => {
    const principal = `${USER}|pat:Client1`;
    expect(redactFields({ principal })).toEqual({ principal: REDACTED });
    expect(principalText(principal)).toBe(REDACTED);
    for (const text of [
      "pat:Client1",
      `x${principal}`,
      `${principal}|pat:b`,
      `admin${USER_ID}`,
    ]) {
      expect(redactLine(JSON.stringify({ principal: text }))).toBe(
        `{"principal":"${REDACTED}"}\n`,
      );
    }
  });

  it.each<[unknown]>([
    [`${USER}|pat:Client1`],
    ["pat:Client1"],
    [{ toString: () => `${USER}|pat:Client1` }],
    [{ user: "Client1" }],
    [["Client1"]],
  ])("wp008_text_given_as_principal_is_never_exempt %j", (principal) => {
    const { logger, lines } = capture();
    logger.info({ principal }, "auth.checked");
    logger.child({ principal }).info("auth.checked");
    expect(lines.map((line) => line.principal)).toEqual([REDACTED, REDACTED]);
  });
});
