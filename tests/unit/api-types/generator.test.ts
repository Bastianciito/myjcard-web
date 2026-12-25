import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { generateApiTypes } from "../../../scripts/api-types/document.mjs";

type Json = Record<string, unknown>;

const PATH = "/api/v1/notes/{id}";
const PATH_PLACE = "#/paths/~1api~1v1~1notes~1{id}/post";
const ID = {
  in: "path",
  name: "id",
  required: true,
  schema: { type: "string" },
};
const TEXT = { type: "string" };

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

function contract(operation: Json = {}, schemas: Json = {}, rest: Json = {}) {
  return JSON.stringify({
    openapi: "3.1.0",
    info: { title: "test", version: "1" },
    paths: {
      [PATH]: {
        post: {
          parameters: [ID],
          responses: { 204: { description: "Done" } },
          ...operation,
        },
      },
    },
    components: { schemas },
    ...rest,
  });
}

function schemaText(schema: unknown): string {
  const other = { type: "object", properties: { a: TEXT }, required: ["a"] };
  const types = generateApiTypes(
    contract({}, { Other: other, Tested: schema }),
  );
  const start = types.indexOf("    Tested: ") + "    Tested: ".length;
  return types.slice(start, types.lastIndexOf(";\n  };\n}\n"));
}

function refusal(document: string): string {
  try {
    generateApiTypes(document);
  } catch (error) {
    return (error as Error).message;
  }
  return "accepted";
}

const OTHER = { $ref: "#/components/schemas/Other" };
const OTHER_TYPE = 'components["schemas"]["Other"]';

describe("WP-010 the generator covers what FastAPI writes", () => {
  it.each(["fastapi", "defaults"])(
    "wp010_the_types_of_a_wide_fastapi_contract_are_stable %s",
    (name) => {
      expect(generateApiTypes(read(`${name}.openapi.json`))).toBe(
        read(`${name}.schema.ts`),
      );
    },
  );

  it.each([
    [{ type: "string", format: "uuid", maxLength: 3 }, "string"],
    [{ type: "integer", minimum: 1 }, "number"],
    [{ type: "number" }, "number"],
    [{ type: "boolean" }, "boolean"],
    [{ type: "null" }, "null"],
    [{ const: "ok", type: "string", default: "ok" }, '"ok"'],
    [{ const: null }, "null"],
    [{ enum: ["a", 1, true, null] }, '"a" | 1 | true | null'],
    [{ enum: [-1, 0, 1], type: "integer" }, "-1 | 0 | 1"],
    [{ ...OTHER, description: "a sibling" }, OTHER_TYPE],
    [{ anyOf: [TEXT, { type: "null" }] }, "string | null"],
    [{ anyOf: [{ type: "integer" }, { type: "number" }] }, "number"],
    [{ oneOf: [OTHER, TEXT] }, `${OTHER_TYPE} | string`],
    [{ allOf: [OTHER] }, OTHER_TYPE],
    [
      { allOf: [OTHER, { anyOf: [TEXT, { type: "null" }] }] },
      `${OTHER_TYPE} & (string | null)`,
    ],
    [{ type: "array", items: TEXT, minItems: 1 }, "string[]"],
    [
      { type: "array", items: { anyOf: [TEXT, { type: "null" }] } },
      "(string | null)[]",
    ],
    [{ type: "object", properties: {} }, "Record<string, never>"],
    [
      { type: "object", additionalProperties: false, properties: {} },
      "Record<string, never>",
    ],
    [
      { type: "object", additionalProperties: true },
      "{\n      [key: string]: unknown;\n    }",
    ],
    [
      { type: "object", additionalProperties: { type: "integer" } },
      "{\n      [key: string]: number;\n    }",
    ],
    [
      {
        type: "object",
        properties: {
          a: TEXT,
          b: TEXT,
          c: { type: "string", default: "" },
          d: { type: "string", readOnly: true },
        },
        required: ["a"],
      },
      "{\n      a: string;\n      b?: string;\n      c?: string;\n      readonly d?: string;\n    }",
    ],
  ])("wp010_schema %j", (schema, expected) => {
    expect(schemaText(schema)).toBe(expected);
  });

  it("wp010_a_default_makes_no_parameter_or_inline_body_required", () => {
    const filled = { type: "string", default: "x" };
    const types = generateApiTypes(
      contract({
        parameters: [ID, { in: "query", name: "limit", schema: filled }],
        requestBody: {
          content: {
            "application/json": {
              schema: { type: "object", properties: { inline: filled } },
            },
          },
        },
      }),
    );
    expect(types).toContain("query?: {\n          limit?: string;");
    expect(types).toContain("requestBody?: {");
    expect(types).toContain("inline?: string;");
  });

  it("wp008_a_range_of_statuses_and_the_default_are_names", () => {
    const types = generateApiTypes(
      contract({ responses: { 200: {}, "4XX": {}, default: {} } }),
    );
    for (const name of ["200", '"4XX"', "default"]) {
      expect(types).toContain(`\n        ${name}: {\n          headers: {`);
    }
  });

  it("wp010_the_same_contract_gives_the_same_types", () => {
    const text = read("fastapi.openapi.json");
    expect(generateApiTypes(text)).toBe(generateApiTypes(text));
  });

  it("wp008_each_member_has_its_line_whatever_its_length", () => {
    const long = { const: "x".repeat(90) };
    const text = `"${long.const}"`;
    const object = { type: "object", properties: { a: long } };
    expect(
      schemaText({
        type: "object",
        properties: { "a-b": { anyOf: [long, OTHER, { type: "null" }] } },
        additionalProperties: { type: "array", items: object },
      }),
    ).toBe(
      [
        "{",
        `      "a-b"?: ${text} | ${OTHER_TYPE} | null;`,
        "    } & {",
        "      [key: string]: {",
        `        a?: ${text};`,
        "      }[];",
        "    }",
      ].join("\n"),
    );
  });

  it.each([
    [{ type: "array", items: { allOf: [OTHER, TEXT] } }, "(O & string)[]"],
    [{ anyOf: [{ allOf: [OTHER, TEXT] }, TEXT] }, "(O & string) | string"],
    [{ allOf: [{ anyOf: [OTHER, TEXT] }, OTHER] }, "(O | string) & O"],
    [
      {
        type: "array",
        items: {
          type: "array",
          items: { anyOf: [{ type: "array", items: TEXT }, OTHER] },
        },
      },
      "(string[] | O)[][]",
    ],
    [
      { anyOf: [{ anyOf: [TEXT, OTHER] }, { type: "null" }] },
      "string | O | null",
    ],
  ])("wp008_nested_types_keep_their_groups %j", (schema, expected) => {
    expect(schemaText(schema)).toBe(expected.replaceAll("O", OTHER_TYPE));
  });

  it("wp010_the_committed_types_hold_no_type_error", () => {
    const file = fileURLToPath(
      new URL("../../../src/lib/api/schema.d.ts", import.meta.url),
    );
    const program = ts.createProgram([file], {
      noEmit: true,
      skipLibCheck: false,
      strict: true,
      types: [],
    });
    const source = program.getSourceFile(file);
    expect(source).toBeDefined();
    expect(program.getSyntacticDiagnostics(source)).toEqual([]);
    expect(program.getSemanticDiagnostics(source)).toEqual([]);
  });
});

describe("WP-008 a field with a default", () => {
  const link = (name: string) => ({ $ref: `#/components/schemas/${name}` });
  const json = (schema: Json) => ({ "application/json": { schema } });
  const sent = (schema: Json) => ({ requestBody: { content: json(schema) } });
  const received = (schema: Json) => ({
    responses: { 200: { content: json(schema) } },
  });
  const filled = { type: "string", default: "x" };
  const model = (properties: Json = {}) => ({
    type: "object",
    properties: { filled, ...properties },
  });
  const Tested = model();
  const holder = (schema: Json) => model({ inner: schema });

  function isRequired(operation: Json, schemas: Json = {}): boolean {
    const types = generateApiTypes(contract(operation, { ...schemas, Tested }));
    const start = types.indexOf("    Tested: {");
    const [, mark] = /^\s+filled(\??): string;/m.exec(types.slice(start)) ?? [];
    expect(mark).toBeDefined();
    return mark === "";
  }

  it.each<[string, Json, Json]>([
    ["directly", received(link("Tested")), {}],
    ["in a list", received({ type: "array", items: link("Tested") }), {}],
    [
      "in a header",
      { responses: { 200: { headers: { A: { schema: link("Tested") } } } } },
      {},
    ],
    [
      "through two components",
      received(link("A")),
      { A: holder(link("B")), B: { anyOf: [link("Tested"), TEXT] } },
    ],
    [
      "through a component that uses itself",
      received(link("A")),
      { A: model({ again: link("A"), inner: link("Tested") }) },
    ],
    [
      "through a chosen alternative",
      received(link("A")),
      {
        A: {
          oneOf: [link("B")],
          discriminator: {
            propertyName: "kind",
            mapping: { b: "#/components/schemas/B" },
          },
        },
        B: model({ kind: { const: "b", default: "b" }, inner: link("Tested") }),
      },
    ],
    [
      "while a request uses its holder's neighbour",
      { ...sent(link("A")), ...received(link("B")) },
      { A: model(), B: holder(link("Tested")) },
    ],
  ])("wp008_is_required_when_only_a_response_uses_it %s", (_name, op, all) => {
    expect(isRequired(op, all)).toBe(true);
  });

  it.each<[string, Json, Json]>([
    ["only a request", sent(link("Tested")), {}],
    ["a request in a list", sent({ type: "array", items: link("Tested") }), {}],
    [
      "a parameter",
      {
        parameters: [ID, { in: "query", name: "q", schema: link("Tested") }],
      },
      {},
    ],
    [
      "a request through another component",
      sent(link("A")),
      { A: holder(link("Tested")) },
    ],
    [
      "a request and a response",
      { ...sent(link("Tested")), ...received(link("Tested")) },
      {},
    ],
    [
      "a request, and a response through another component",
      { ...sent(link("Tested")), ...received(link("A")) },
      { A: holder(link("Tested")) },
    ],
    [
      "a response, and a request through another component",
      { ...sent(link("A")), ...received(link("Tested")) },
      { A: holder(link("Tested")) },
    ],
    [
      "both through other components",
      { ...sent(link("A")), ...received(link("B")) },
      { A: holder(link("Tested")), B: holder(link("Tested")) },
    ],
    ["no operation", {}, {}],
    ["a component that no operation uses", {}, { A: holder(link("Tested")) }],
  ])("wp008_is_optional_when_used_by %s", (_name, operation, schemas) => {
    expect(isRequired(operation, schemas)).toBe(false);
  });

  it("wp008_is_required_in_a_response_without_a_component", () => {
    const types = generateApiTypes(contract(received(model())));
    expect(types).toContain("{\n              filled: string;");
  });

  it("wp008_the_other_methods_and_paths_count_too", () => {
    const answers = { responses: { 204: {} } };
    const types = generateApiTypes(
      contract(
        {},
        { Tested },
        {
          paths: {
            "/a": { get: received(link("Tested")) },
            "/b": { put: { ...answers, ...sent(link("Tested")) } },
          },
        },
      ),
    );
    expect(types).toContain("Tested: {\n      filled?: string;");
  });

  it("wp008_a_field_that_chooses_an_alternative_is_always_required", () => {
    const kind = { const: "a", default: "a" };
    const inner = model({ kind });
    const types = generateApiTypes(
      contract(sent(link("Choice")), {
        Choice: {
          oneOf: [link("A")],
          discriminator: {
            propertyName: "kind",
            mapping: { a: "#/components/schemas/A" },
          },
        },
        A: model({ kind, inner }),
      }),
    );
    expect(types).toContain(
      [
        "    A: {",
        "      filled?: string;",
        '      kind: "a";',
        "      inner?: {",
        "        filled?: string;",
        '        kind?: "a";',
        "      };",
        "    };",
      ].join("\n"),
    );
  });
});

describe("WP-010 the generator refuses what it does not know", () => {
  const unsupported = "this part of OpenAPI is not supported";
  const variant = (kind: Json) => ({
    type: "object",
    properties: { kind },
    required: ["kind"],
  });
  const chosenBy = (mapping: Json) => ({
    oneOf: [{ $ref: "#/components/schemas/A" }],
    discriminator: { propertyName: "kind", mapping },
  });
  const toA = { a: "#/components/schemas/A" };

  it.each<[unknown, string, string]>([
    [{}, "", "the schema does not say its type"],
    [{ title: "Any" }, "", "the schema does not say its type"],
    [true, "", "expected an object"],
    [null, "", "expected an object"],
    [{ type: "object" }, "", "an object needs properties"],
    [{ type: "array" }, "", '"items" is missing'],
    [{ type: ["string", "null"] }, "/type", "not supported"],
    [{ type: "file" }, "/type", "not supported"],
    [{ type: "constructor" }, "/type", "not supported"],
    [{ type: "string", nullable: true }, "/nullable", unsupported],
    [{ type: "string", "x-a/b~c": 1 }, "/x-a~1b~0c", unsupported],
    [{ type: "string", properties: {} }, "/properties", unsupported],
    [{ not: TEXT, type: "string" }, "/not", unsupported],
    [{ type: "array", prefixItems: [TEXT] }, "/prefixItems", unsupported],
    [
      { type: "object", properties: {}, patternProperties: {} },
      "/patternProperties",
      unsupported,
    ],
    [
      { type: "object", additionalProperties: true, propertyNames: {} },
      "/propertyNames",
      unsupported,
    ],
    [{ anyOf: [TEXT], type: "string" }, "/type", unsupported],
    [{ allOf: [OTHER], properties: {} }, "/properties", unsupported],
    [{ ...OTHER, enum: ["a"] }, "/enum", unsupported],
    [{ anyOf: [] }, "/anyOf", "at least one item"],
    [{ enum: [] }, "/enum", "at least one item"],
    [{ enum: ["a", {}] }, "/enum/1", "expected a string"],
    [{ const: 1.5 }, "/const", "expected a string"],
    [{ const: "1", type: "integer" }, "/const", "does not match the type"],
    [{ $ref: "#/components/schemas/Gone" }, "/$ref", "must name a schema"],
    [{ $ref: "#/components/schemas/toString" }, "/$ref", "must name a schema"],
    [{ $ref: "other.json#/A" }, "/$ref", "must name a schema"],
    [
      { type: "object", properties: { a: {} } },
      "/properties/a",
      "does not say its type",
    ],
    [{ type: "object", properties: null }, "/properties", "expected an object"],
    [
      { type: "object", properties: { a: TEXT }, required: ["b"] },
      "/required",
      "must list names of the properties",
    ],
    [
      { type: "object", additionalProperties: {} },
      "/additionalProperties",
      "does not say its type",
    ],
    [
      { type: "object", additionalProperties: null },
      "/additionalProperties",
      "expected an object",
    ],
    [{ oneOf: [] }, "/oneOf", "at least one item"],
    [{ allOf: [] }, "/allOf", "at least one item"],
    [{ anyOf: TEXT }, "/anyOf", "at least one item"],
    [{ anyOf: [TEXT, {}] }, "/anyOf/1", "does not say its type"],
    [{ oneOf: [{}] }, "/oneOf/0", "does not say its type"],
    [{ allOf: [{}] }, "/allOf/0", "does not say its type"],
    [{ type: "array", items: {} }, "/items", "does not say its type"],
    [{ enum: [2 ** 53] }, "/enum/0", "expected a string"],
    [{ const: 1, type: "boolean" }, "/const", "does not match the type"],
    [{ const: 1.5, type: "integer" }, "/const", "does not match the type"],
    [{ const: true, type: "number" }, "/const", "does not match the type"],
    [{ const: 1, type: "string" }, "/const", "does not match the type"],
    [{ const: "", type: "null" }, "/const", "does not match the type"],
    [{ const: "a", type: "object" }, "/const", "does not match the type"],
    [{ enum: ["a", 1], type: "string" }, "/enum/1", "does not match the type"],
    [{ $ref: 1 }, "/$ref", "must name a schema"],
    [
      { type: "object", properties: { a: TEXT }, required: "a" },
      "/required",
      "must list names of the properties",
    ],
    [
      { type: "object", properties: { a: { ...TEXT, readOnly: 1 } } },
      "/properties/a/readOnly",
      "expected true or false",
    ],
  ])("wp010_schema_refused %j", (schema, place, problem) => {
    const message = refusal(contract({}, { Other: TEXT, Tested: schema }));
    expect(message).toContain(`"#/components/schemas/Tested${place}": `);
    expect(message).toContain(problem);
  });

  it.each([
    ["a mapping without the value", { const: "a" }, { b: toA.a }],
    ["a value without a mapping", { enum: ["a", "b"] }, toA],
    ["a free text", TEXT, toA],
  ])(
    "wp010_a_discriminator_that_lies_is_refused %s",
    (_name, kind, mapping) => {
      const schemas = { A: variant(kind), Tested: chosenBy(mapping) };
      expect(refusal(contract({}, schemas))).toContain(
        "/Tested/discriminator/mapping",
      );
      const good = { A: variant({ const: "a" }), Tested: chosenBy(toA) };
      expect(refusal(contract({}, good))).toBe("accepted");
    },
  );

  it("wp008_the_default_422_of_fastapi_is_refused", () => {
    const schemas = {
      HTTPValidationError: {
        type: "object",
        properties: {
          detail: {
            type: "array",
            items: { $ref: "#/components/schemas/ValidationError" },
          },
        },
      },
      ValidationError: {
        type: "object",
        properties: { msg: TEXT, input: { title: "Input" } },
        required: ["msg"],
      },
    };
    expect(refusal(contract({}, schemas))).toBe(
      '"#/components/schemas/ValidationError/properties/input": the schema does not say its type',
    );
  });

  it("wp010_a_discriminator_that_may_be_absent_is_refused", () => {
    const absent = { ...variant({ const: "a" }), required: [] };
    const schemas = { A: absent, Tested: chosenBy(toA) };
    expect(refusal(contract({}, schemas))).toContain(
      "/Tested/discriminator/mapping",
    );
  });

  const KEYWORDS: Json = {
    $ref: OTHER.$ref,
    additionalProperties: true,
    allOf: [TEXT],
    anyOf: [TEXT],
    const: "a",
    discriminator: { propertyName: "kind", mapping: toA },
    enum: ["a"],
    items: TEXT,
    oneOf: [TEXT],
    properties: {},
    required: [],
    type: "string",
  };

  it.each<[Json, string[]]>([
    [OTHER, ["$ref"]],
    [{ const: "a" }, ["const", "type"]],
    [{ enum: ["a"] }, ["enum", "type"]],
    [{ anyOf: [TEXT] }, ["anyOf"]],
    [chosenBy(toA), ["oneOf", "discriminator"]],
    [{ allOf: [TEXT] }, ["allOf"]],
    [TEXT, ["type", "const", "enum"]],
    [{ type: "array", items: TEXT }, ["type", "items"]],
    [
      { type: "object", properties: {} },
      ["type", "properties", "required", "additionalProperties"],
    ],
  ])("wp008_no_other_keyword_may_stand_beside %j", (schema, own) => {
    const others = Object.entries(KEYWORDS).filter(
      ([key]) => !own.includes(key),
    );
    const schemas = { A: variant({ const: "a" }), Other: TEXT };
    expect(refusal(contract({}, { ...schemas, Tested: schema }))).toBe(
      "accepted",
    );
    for (const [key, value] of others) {
      const Tested = { ...schema, [key]: value };
      expect(refusal(contract({}, { ...schemas, Tested })), key).toContain(
        unsupported,
      );
    }
  });

  const withoutKind = { type: "object", properties: { other: TEXT } };
  const discriminatorPlace = "/Tested/discriminator";

  it.each<[string, unknown, Json, string, string]>([
    [
      "an unknown key",
      variant({ const: "a" }),
      { discriminator: { ...chosenBy(toA).discriminator, "x-a": 1 } },
      `${discriminatorPlace}/x-a`,
      unsupported,
    ],
    [
      "something that is not an object",
      variant({ const: "a" }),
      { discriminator: "kind" },
      discriminatorPlace,
      "expected an object",
    ],
    [
      "no property",
      variant({ const: "a" }),
      { discriminator: { mapping: toA } },
      discriminatorPlace,
      '"propertyName" is missing',
    ],
    [
      "no mapping",
      variant({ const: "a" }),
      { discriminator: { propertyName: "kind" } },
      discriminatorPlace,
      '"mapping" is missing',
    ],
    [
      "an empty mapping",
      variant({ const: "a" }),
      chosenBy({}),
      `${discriminatorPlace}/mapping`,
      "does not match the values",
    ],
    [
      "an empty mapping for a free text",
      variant(TEXT),
      chosenBy({}),
      `${discriminatorPlace}/mapping`,
      "does not match the values",
    ],
    [
      "a mapping that is not an object",
      variant({ const: "a" }),
      { discriminator: { propertyName: "kind", mapping: [] } },
      `${discriminatorPlace}/mapping`,
      "expected an object",
    ],
    [
      "a mapping to a schema that is no alternative",
      variant({ const: "a" }),
      chosenBy({ ...toA, b: "#/components/schemas/Other" }),
      `${discriminatorPlace}/mapping/b`,
      "must name one of the alternatives",
    ],
    [
      "an alternative without a name",
      variant({ const: "a" }),
      { ...chosenBy(toA), oneOf: [variant({ const: "a" })] },
      "/Tested/oneOf/0",
      "must name a schema",
    ],
    [
      "an alternative that is not an object",
      variant({ const: "a" }),
      { ...chosenBy(toA), oneOf: ["A"] },
      "/Tested/oneOf/0",
      "expected an object",
    ],
    [
      "no alternative",
      variant({ const: "a" }),
      { ...chosenBy(toA), oneOf: [] },
      "/Tested/oneOf",
      "at least one item",
    ],
    [
      "an alternative without the property",
      withoutKind,
      chosenBy(toA),
      `${discriminatorPlace}/mapping`,
      "does not match the values",
    ],
    [
      "an empty mapping for an alternative without the property",
      withoutKind,
      chosenBy({}),
      `${discriminatorPlace}/mapping`,
      "does not match the values",
    ],
    [
      "an alternative whose required is not a list",
      { ...variant({ const: "a" }), required: 1 },
      chosenBy(toA),
      `${discriminatorPlace}/mapping`,
      "does not match the values",
    ],
  ])(
    "wp008_a_discriminator_is_refused_with %s",
    (_name, alternative, change, place, problem) => {
      const schemas = {
        Tested: { ...chosenBy(toA), ...change },
        A: alternative,
        Other: variant({ const: "b" }),
      };
      const message = refusal(contract({}, schemas));
      expect(message).toContain(`"#/components/schemas${place}": `);
      expect(message).toContain(problem);
    },
  );

  it.each<[unknown, string]>([
    [null, "/A"],
    [{ type: "object", properties: [] }, "/A/properties"],
    [{ type: "object", properties: { kind: true } }, "/A/properties/kind"],
  ])("wp008_a_broken_alternative_is_refused %j", (alternative, place) => {
    const schemas = { Tested: chosenBy(toA), A: alternative };
    expect(refusal(contract({}, schemas))).toBe(
      `"#/components/schemas${place}": expected an object`,
    );
  });

  const body = (content: Json) => ({ requestBody: { content } });
  const answer = (response: Json) => ({ responses: { 200: response } });

  it.each<[Json, string]>([
    [{ callbacks: {} }, "/callbacks"],
    [{ servers: [] }, "/servers"],
    [{ parameters: {} }, "/parameters"],
    [{ parameters: [ID, ID] }, "/parameters"],
    [{ parameters: [{ $ref: "#/x" }] }, "/parameters/0/$ref"],
    [{ parameters: [{ ...ID, style: "label" }] }, "/parameters/0/style"],
    [{ parameters: [{ ...ID, in: "body" }] }, "/parameters/0"],
    [{ parameters: [{ ...ID, required: false }] }, "/parameters/0"],
    [{ parameters: [{ ...ID, required: "yes" }] }, "/parameters/0/required"],
    [{ parameters: [] }, ""],
    [{ parameters: [{ ...ID, name: "other" }] }, ""],
    [{ requestBody: { $ref: "#/x" } }, "/requestBody/$ref"],
    [body({}), "/requestBody/content"],
    [body({ json: { schema: TEXT } }), "/requestBody/content/json"],
    [
      body({ "application/json": {} }),
      "/requestBody/content/application~1json",
    ],
    [
      body({ "multipart/form-data": { schema: TEXT, encoding: {} } }),
      "/requestBody/content/multipart~1form-data/encoding",
    ],
    [{ responses: {} }, "/responses"],
    [{ responses: { ok: { description: "" } } }, "/responses/ok"],
    [answer({ links: {} }), "/responses/200/links"],
    [answer({ headers: { ETag: {} } }), "/responses/200/headers/ETag"],
    [{ parameters: [null] }, "/parameters/0"],
    [{ parameters: [{ ...ID, content: {} }] }, "/parameters/0/content"],
    [{ parameters: [{ ...ID, explode: true }] }, "/parameters/0/explode"],
    [{ parameters: [{ in: "path", schema: TEXT }] }, "/parameters/0"],
    [{ parameters: [{ name: "id", schema: TEXT }] }, "/parameters/0"],
    [{ parameters: [{ ...ID, name: 1 }] }, "/parameters/0"],
    [{ parameters: [{ ...ID, schema: {} }] }, "/parameters/0/schema"],
    [
      { parameters: [{ in: "path", name: "id", required: true }] },
      "/parameters/0",
    ],
    [{ requestBody: null }, "/requestBody"],
    [{ requestBody: {} }, "/requestBody"],
    [{ requestBody: { content: null } }, "/requestBody/content"],
    [
      { requestBody: { content: { "a/b": { schema: TEXT } }, required: 1 } },
      "/requestBody/required",
    ],
    [body({ "a/b": null }), "/requestBody/content/a~1b"],
    [body({ "a/b": { schema: {} } }), "/requestBody/content/a~1b/schema"],
    [
      body({ "a/b": { schema: TEXT, "x-a": 1 } }),
      "/requestBody/content/a~1b/x-a",
    ],
    [{ responses: undefined }, ""],
    [{ responses: null }, "/responses"],
    [{ responses: { 200: null } }, "/responses/200"],
    [{ responses: { 600: { description: "" } } }, "/responses/600"],
    [{ responses: { "2xx": { description: "" } } }, "/responses/2xx"],
    [answer({ content: {} }), "/responses/200/content"],
    [answer({ headers: [] }), "/responses/200/headers"],
    [answer({ headers: { ETag: null } }), "/responses/200/headers/ETag"],
    [
      answer({ headers: { ETag: { schema: TEXT, style: "simple" } } }),
      "/responses/200/headers/ETag/style",
    ],
    [
      answer({ headers: { ETag: { schema: TEXT, required: "yes" } } }),
      "/responses/200/headers/ETag/required",
    ],
    [
      answer({ headers: { ETag: { schema: {} } } }),
      "/responses/200/headers/ETag/schema",
    ],
  ])("wp010_operation_refused %j", (operation, place) => {
    expect(refusal(contract(operation))).toContain(`"${PATH_PLACE}${place}": `);
  });

  it.each([
    ["/a/{id}/{id}", ["id"]],
    ["/a/{id", ["id"]],
    ["/a/id}", ["id"]],
    ["/a/{{id}}", ["id"]],
    ["/a/{}", [""]],
    ["/a/{i-d}", ["i-d"]],
    ["/a/{id:path}", ["id:path"]],
    ["/a/{id}/{b}", ["id"]],
    ["/a/{id}", ["id", "b"]],
    ["/a", ["id"]],
  ])("wp008_a_path_is_refused %s with %j", (path, names) => {
    const parameters = names.map((name) => ({ ...ID, name }));
    const operation = { parameters, responses: { 204: {} } };
    expect(
      refusal(contract({}, {}, { paths: { [path]: { get: operation } } })),
    ).toBe(
      `"#/paths/${path.replaceAll("/", "~1")}/get": the path parameters do not match the path`,
    );
  });

  it("wp008_one_name_may_be_in_the_path_and_in_the_query", () => {
    const inQuery = { in: "query", name: "id", schema: { type: "integer" } };
    const types = generateApiTypes(contract({ parameters: [ID, inQuery] }));
    expect(types).toContain("query?: {\n          id?: number;\n        };");
    expect(types).toContain("path: {\n          id: string;\n        };");
  });

  it.each<[Json, string]>([
    [{ openapi: "3.0.3" }, "#/openapi"],
    [{ openapi: "4.0.0" }, "#/openapi"],
    [{ paths: {} }, "#/paths"],
    [{ paths: { "no-slash": {} } }, "#/paths/no-slash"],
    [{ paths: { "/a": { parameters: [] } } }, "#/paths/~1a/parameters"],
    [{ paths: { "/a": { $ref: "#/x" } } }, "#/paths/~1a/$ref"],
    [{ webhooks: {} }, "#/webhooks"],
    [{ servers: [] }, "#/servers"],
    [{ components: { parameters: {} } }, "#/components/parameters"],
    [{ components: { responses: {} } }, "#/components/responses"],
    [{ components: { requestBodies: {} } }, "#/components/requestBodies"],
    [{ components: { headers: {} } }, "#/components/headers"],
    [{ components: { pathItems: {} } }, "#/components/pathItems"],
    [{ components: [] }, "#/components"],
    [{ components: { schemas: [] } }, "#/components/schemas"],
    [{ openapi: undefined }, "#"],
    [{ openapi: "3.1" }, "#/openapi"],
    [{ openapi: "13.1.0" }, "#/openapi"],
    [{ paths: undefined }, "#"],
    [{ paths: null }, "#/paths"],
    [{ paths: { "/a": null } }, "#/paths/~1a"],
    [{ paths: { "/a": { servers: [] } } }, "#/paths/~1a/servers"],
    [{ paths: { "/a": { query: {} } } }, "#/paths/~1a/query"],
    [{ paths: { "/a": { get: null } } }, "#/paths/~1a/get"],
  ])("wp010_document_refused %j", (rest, place) => {
    expect(refusal(contract({}, {}, rest))).toContain(`"${place}": `);
  });

  it("wp010_text_that_is_not_json_is_refused", () => {
    expect(refusal("{")).not.toBe("accepted");
    expect(refusal("[]")).toContain('"#": expected an object');
  });
});

describe("WP-010 a contract cannot write code into the types", () => {
  const HOSTILE = [
    "__proto__",
    "constructor",
    'a"; export const stolen = 1; type b = "',
    "a'b`c${1}",
    "a\nb\r\u2028\u2029c",
    "a */ b /* c",
    "// a",
    "back\\slash\\",
    'a\\"b',
    "猫\u0000\ud800",
    "]: never; }",
    "a: string; b",
    "",
  ];

  function names(node: ts.Node): string[] {
    return ts.isIdentifier(node) || ts.isStringLiteral(node)
      ? [node.text]
      : node.getChildren().flatMap(names);
  }

  it.each(HOSTILE)("wp010_hostile_text_stays_text %j", (text) => {
    const hostile = JSON.parse(
      `{${JSON.stringify(text)}: {"type": "string"}}`,
    ) as Json;
    const reference = text.replaceAll("~", "~0").replaceAll("/", "~1");
    const types = generateApiTypes(
      JSON.stringify({
        openapi: "3.1.0",
        info: { title: text, description: text },
        paths: {
          [`/${text.replaceAll(/[{}]/g, "")}`]: {
            get: {
              operationId: text,
              summary: text,
              parameters: [{ in: "query", name: text, schema: TEXT }],
              responses: { 200: { description: text } },
            },
          },
        },
        components: {
          schemas: {
            Holder: { type: "object", properties: hostile, description: text },
            Values: { enum: [text, `${text}2`], title: text },
            Fixed: { const: text },
            ...(text === ""
              ? {}
              : { Link: { $ref: `#/components/schemas/${reference}` } }),
          },
        },
      }).replace(
        '"schemas":{',
        `"schemas":{${JSON.stringify(text)}:{"type":"null"},`,
      ),
    );
    const source = ts.createSourceFile(
      "schema.ts",
      types,
      ts.ScriptTarget.Latest,
      true,
    );
    expect(
      ts.transpileModule(types, { reportDiagnostics: true }).diagnostics,
    ).toEqual([]);
    expect(source.statements.map(({ kind }) => kind)).toEqual([
      ts.SyntaxKind.InterfaceDeclaration,
      ts.SyntaxKind.InterfaceDeclaration,
    ]);
    expect(
      names(source).filter((name) => name === text).length,
    ).toBeGreaterThanOrEqual(5);
    expect(types).toMatch(/^[\n -~]*$/);
  });
});
