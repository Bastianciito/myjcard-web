import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import prettier from "prettier";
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
  it("wp010_the_types_of_a_wide_fastapi_contract_are_stable", () => {
    expect(generateApiTypes(read("fastapi.openapi.json"))).toBe(
      read("fastapi.schema.ts"),
    );
  });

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
      "{\n      a: string;\n      b?: string;\n      c: string;\n      readonly d?: string;\n    }",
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

  it("wp010_the_same_contract_gives_the_same_types", () => {
    const text = read("fastapi.openapi.json");
    expect(generateApiTypes(text)).toBe(generateApiTypes(text));
  });

  it("wp010_long_types_are_written_as_prettier_writes_them", async () => {
    const long = (length: number) => ({ const: "x".repeat(length) });
    const object = {
      type: "object",
      properties: { "a-b": long(5), plain: long(70) },
      additionalProperties: { anyOf: [long(30), long(31), long(32)] },
    };
    const variants = [1, 12, 19, 20, 21, 22, 23, 24, 40].flatMap((length) => {
      const union = { anyOf: [long(length), long(length + 1), OTHER] };
      return [
        union,
        { type: "array", items: union },
        { anyOf: [{ type: "array", items: union }, { type: "null" }] },
        { allOf: [union, OTHER, object, object] },
        { allOf: [OTHER, OTHER, union] },
        { anyOf: [object, { type: "null" }] },
        { anyOf: [object, OTHER, { allOf: [OTHER, union] }] },
        { type: "array", items: { anyOf: [object, { type: "null" }] } },
        {
          type: "object",
          additionalProperties: { type: "array", items: union },
        },
      ];
    });
    const types = generateApiTypes(
      contract(
        {},
        {
          Other: object,
          ...Object.fromEntries(
            variants.map((schema, index) => [`V${index}`, schema]),
          ),
        },
      ),
    );
    expect(await prettier.format(types, { parser: "typescript" })).toBe(types);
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

  it.each([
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

  it("wp010_a_discriminator_that_may_be_absent_is_refused", () => {
    const absent = { ...variant({ const: "a" }), required: [] };
    const schemas = { A: absent, Tested: chosenBy(toA) };
    expect(refusal(contract({}, schemas))).toContain(
      "/Tested/discriminator/mapping",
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
  ])("wp010_operation_refused %j", (operation, place) => {
    expect(refusal(contract(operation))).toContain(`"${PATH_PLACE}${place}": `);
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
