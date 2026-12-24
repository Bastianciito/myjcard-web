import createClient from "openapi-fetch";
import { describe, expect, expectTypeOf, it } from "vitest";

import type { components, paths } from "./fastapi.schema";

type Schemas = components["schemas"];

const ID = "0193f2a0-0000-7000-8000-000000000000";
const deckId = { path: { deck_id: ID } };
const key = { header: { "idempotency-key": "1" } };

function answering(status: number, body?: unknown) {
  return createClient<paths>({
    baseUrl: "http://api.test",
    fetch: () =>
      Promise.resolve(
        body === undefined
          ? new Response(null, { status })
          : new Response(JSON.stringify(body), { status }),
      ),
  });
}

describe("WP-010 openapi-fetch calls typed from generated types", () => {
  it("wp010_right_calls_compile_and_type_their_answers", async () => {
    const client = answering(200, { items: [], next_cursor: null });
    const page = await client.GET("/api/v1/decks", {
      params: { query: { cursor: null, state: ["new", "review"] } },
    });
    expectTypeOf(page.data).toEqualTypeOf<Schemas["Page"] | undefined>();
    expectTypeOf(page.error).toEqualTypeOf<Schemas["Problem"] | undefined>();
    expect(page.data?.items).toEqual([]);

    const { data } = await client.GET("/api/v1/search", {
      params: { query: { q: "x", direction: "desc" } },
    });
    expectTypeOf(data).toEqualTypeOf<Schemas["Note-Output"][] | undefined>();
  });

  it("wp010_a_204_has_no_data", async () => {
    const { data, response } = await answering(204).DELETE(
      "/api/v1/decks/{deck_id}",
      { params: deckId },
    );
    expectTypeOf(data).toEqualTypeOf<undefined>();
    expect(data).toBeUndefined();
    expect(response.status).toBe(204);
  });

  it("wp010_bodies_headers_and_paths_are_checked", () => {
    const { GET, POST, PATCH } = answering(200);
    const body = { name: "Kanji", tags: [] };
    const right = [
      () => GET("/api/v1/decks"),
      () => POST("/api/v1/decks", { params: key, body }),
      () => PATCH("/api/v1/decks/{deck_id}", { params: deckId }),
      () => PATCH("/api/v1/decks/{deck_id}", { params: deckId, body }),
      () => POST("/api/v1/media", { body: { file: "binary", note: null } }),
    ];
    const wrong = [
      // @ts-expect-error unknown path
      () => GET("/api/v1/nope"),
      // @ts-expect-error unknown method
      () => POST("/api/v1/search"),
      // @ts-expect-error missing query
      () => GET("/api/v1/search"),
      // @ts-expect-error missing required query parameter
      () => GET("/api/v1/search", { params: { query: {} } }),
      // @ts-expect-error value outside the enum
      () => GET("/api/v1/decks", { params: { query: { state: ["old"] } } }),
      // @ts-expect-error wrong parameter type
      () => GET("/api/v1/decks", { params: { query: { limit: "50" } } }),
      // @ts-expect-error missing path parameter
      () => PATCH("/api/v1/decks/{deck_id}", { params: {} }),
      // @ts-expect-error missing required header
      () => POST("/api/v1/decks", { body }),
      // @ts-expect-error missing required body
      () => POST("/api/v1/decks", { params: key }),
      // @ts-expect-error missing body field
      () => POST("/api/v1/decks", { params: key, body: { tags: [] } }),
      () =>
        // @ts-expect-error wrong type inside the body
        POST("/api/v1/decks", { params: key, body: { ...body, tags: [1] } }),
    ];
    expect([right.length, wrong.length]).toEqual([5, 11]);
  });

  it("wp010_a_discriminated_union_narrows", () => {
    const textOf = (content: Schemas["Note-Output"]["content"]) => {
      if (content.kind === "text") {
        expectTypeOf(content).toEqualTypeOf<Schemas["Text"]>();
        return content.text;
      }
      expectTypeOf(content).toEqualTypeOf<Schemas["Cloze"]>();
      return content.blanks.join();
    };
    expect(textOf({ kind: "text", text: "a" })).toBe("a");
    expect(textOf({ kind: "cloze", blanks: [1, 2] })).toBe("1,2");
  });
});
