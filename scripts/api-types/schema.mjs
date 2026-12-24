import { keyText, stringLiteral } from "./layout.mjs";
import {
  at,
  readFlag,
  readList,
  readObject,
  readOptional,
  readRequired,
  refuse,
  refuseUnknownKeys,
} from "./reading.mjs";

const COMPONENT = /^#\/components\/schemas\/([^/%]+)$/;

const KEYWORDS_WITHOUT_EFFECT = new Set([
  "contentEncoding",
  "contentMediaType",
  "default",
  "deprecated",
  "description",
  "example",
  "examples",
  "exclusiveMaximum",
  "exclusiveMinimum",
  "format",
  "maxItems",
  "maxLength",
  "maxProperties",
  "maximum",
  "minItems",
  "minLength",
  "minProperties",
  "minimum",
  "multipleOf",
  "pattern",
  "readOnly",
  "title",
  "uniqueItems",
  "writeOnly",
]);

const SCALARS = new Map([
  ["boolean", { text: "boolean", accepts: (v) => typeof v === "boolean" }],
  ["integer", { text: "number", accepts: (v) => Number.isInteger(v) }],
  ["null", { text: "null", accepts: (v) => v === null }],
  ["number", { text: "number", accepts: (v) => typeof v === "number" }],
  ["string", { text: "string", accepts: (v) => typeof v === "string" }],
]);

const FORMS = [
  { keyword: "$ref", keys: new Set(["$ref"]), read: referenceType },
  { keyword: "const", keys: new Set(["const", "type"]), read: constType },
  { keyword: "enum", keys: new Set(["enum", "type"]), read: enumType },
  { keyword: "anyOf", keys: new Set(["anyOf"]), read: anyOfType },
  {
    keyword: "oneOf",
    keys: new Set(["oneOf", "discriminator"]),
    read: oneOfType,
  },
  { keyword: "allOf", keys: new Set(["allOf"]), read: allOfType },
];

const TYPE_KEYS = new Set(["type"]);
const ARRAY_KEYS = new Set(["type", "items"]);
const OBJECT_KEYS = new Set([
  "type",
  "properties",
  "required",
  "additionalProperties",
]);
const DISCRIMINATOR_KEYS = new Set(["propertyName", "mapping"]);

export const EMPTY_OBJECT = text("Record<string, never>");
export const NEVER = text("never");
export const UNKNOWN = text("unknown");

function text(value) {
  return { kind: "text", text: value };
}

export function objectOrEmpty(members) {
  return members.length === 0 ? EMPTY_OBJECT : { kind: "object", members };
}

function combine(kind, types) {
  const flat = types.flatMap((type) =>
    type.kind === kind ? type.types : [type],
  );
  const distinct = [
    ...new Map(flat.map((type) => [JSON.stringify(type), type])).values(),
  ];
  return distinct.length === 1 ? distinct[0] : { kind, types: distinct };
}

function resolve(reference, place, context) {
  const name =
    typeof reference === "string"
      ? COMPONENT.exec(reference)?.[1]
          ?.replaceAll("~1", "/")
          .replaceAll("~0", "~")
      : undefined;
  if (name === undefined || !Object.hasOwn(context.schemas, name)) {
    refuse(place, "must name a schema of #/components/schemas");
  }
  context.references.add(name);
  return { name, schema: context.schemas[name] };
}

function referenceType(schema, place, context) {
  const { name } = resolve(schema.$ref, at(place, "$ref"), context);
  return text(`components["schemas"][${stringLiteral(name)}]`);
}

function literalType(value, schema, place) {
  if (Object.hasOwn(schema, "type")) {
    const scalar = SCALARS.get(schema.type);
    if (scalar === undefined || !scalar.accepts(value)) {
      refuse(place, "the value does not match the type next to it");
    }
  }
  if (typeof value === "string") {
    return text(stringLiteral(value));
  }
  if (Number.isSafeInteger(value) || typeof value === "boolean") {
    return text(String(value));
  }
  return value === null
    ? text("null")
    : refuse(place, "expected a string, a whole number, a boolean or null");
}

function constType(schema, place) {
  return literalType(schema.const, schema, at(place, "const"));
}

function enumType(schema, place) {
  const list = at(place, "enum");
  return combine(
    "union",
    readList(schema.enum, list).map((value, index) =>
      literalType(value, schema, at(list, index)),
    ),
  );
}

function alternatives(schema, keyword, place, context) {
  const list = at(place, keyword);
  return readList(schema[keyword], list).map((item, index) =>
    schemaType(item, at(list, index), context),
  );
}

function anyOfType(schema, place, context) {
  return combine("union", alternatives(schema, "anyOf", place, context));
}

function allOfType(schema, place, context) {
  return combine("intersection", alternatives(schema, "allOf", place, context));
}

function oneOfType(schema, place, context) {
  if (Object.hasOwn(schema, "discriminator")) {
    checkDiscriminator(schema, place, context);
  }
  return combine("union", alternatives(schema, "oneOf", place, context));
}

function checkDiscriminator(schema, place, context) {
  const discriminatorPlace = at(place, "discriminator");
  const discriminator = readObject(schema.discriminator, discriminatorPlace);
  refuseUnknownKeys(discriminator, discriminatorPlace, DISCRIMINATOR_KEYS);
  const property = readRequired(
    discriminator,
    "propertyName",
    discriminatorPlace,
  );
  const mappingPlace = at(discriminatorPlace, "mapping");
  const mapping = readObject(
    readRequired(discriminator, "mapping", discriminatorPlace),
    mappingPlace,
  );
  const list = at(place, "oneOf");
  const values = new Map(
    readList(schema.oneOf, list).map((item, index) => {
      const reference = readObject(item, at(list, index)).$ref;
      const target = resolve(reference, at(list, index), context);
      const targetPlace = at("#/components/schemas", target.name);
      context.choosers.push({ name: target.name, property });
      return [reference, fixedValues(target.schema, property, targetPlace)];
    }),
  );
  const mapped = new Map([...values.keys()].map((name) => [name, new Set()]));
  for (const [value, reference] of Object.entries(mapping)) {
    if (!mapped.has(reference)) {
      refuse(at(mappingPlace, value), "must name one of the alternatives");
    }
    mapped.get(reference).add(value);
  }
  for (const [reference, names] of mapped) {
    const fixed = values.get(reference);
    if (names.size === 0 || names.symmetricDifference(fixed).size > 0) {
      refuse(
        mappingPlace,
        `does not match the values that ${JSON.stringify(reference)} fixes and requires`,
      );
    }
  }
}

function fixedValues(value, name, place) {
  const schema = readObject(value, place);
  const propertiesPlace = at(place, "properties");
  const property = readOptional(
    readObject(readOptional(schema, "properties", {}), propertiesPlace),
    name,
    {},
  );
  const {
    default: filled,
    enum: list,
    const: only,
  } = readObject(property, at(propertiesPlace, name));
  const required = readOptional(schema, "required", []);
  const isPresent =
    filled !== undefined ||
    (Array.isArray(required) && required.includes(name));
  const values = Array.isArray(list) ? list : [only];
  return new Set(isPresent ? values : []);
}

function arrayType(schema, place, context) {
  refuseUnknownKeys(schema, place, KEYWORDS_WITHOUT_EFFECT, ARRAY_KEYS);
  const items = readRequired(schema, "items", place);
  return {
    kind: "array",
    item: schemaType(items, at(place, "items"), context),
  };
}

function objectType(schema, place, context) {
  refuseUnknownKeys(schema, place, KEYWORDS_WITHOUT_EFFECT, OBJECT_KEYS);
  const hasProperties = Object.hasOwn(schema, "properties");
  const hasAdditional = Object.hasOwn(schema, "additionalProperties");
  if (!hasProperties && !hasAdditional) {
    refuse(place, "an object needs properties or additionalProperties");
  }
  const properties = propertyMembers(schema, place, context);
  const additional = additionalMembers(schema, place, context);
  return properties.length > 0 && additional.length > 0
    ? combine("intersection", [
        objectOrEmpty(properties),
        objectOrEmpty(additional),
      ])
    : objectOrEmpty([...properties, ...additional]);
}

function propertyMembers(schema, place, context) {
  const propertiesPlace = at(place, "properties");
  const properties = readObject(
    readOptional(schema, "properties", {}),
    propertiesPlace,
  );
  const required = readOptional(schema, "required", []);
  if (
    !Array.isArray(required) ||
    !required.every((name) => Object.hasOwn(properties, name))
  ) {
    refuse(at(place, "required"), "must list names of the properties");
  }
  return Object.entries(properties).map(([name, property]) => {
    const propertyPlace = at(propertiesPlace, name);
    const type = schemaType(property, propertyPlace, context);
    const isFilled = context.isReceived && Object.hasOwn(property, "default");
    return {
      key: keyText(name),
      isOptional: !required.includes(name) && !isFilled,
      isReadonly: readFlag(property, "readOnly", propertyPlace),
      type,
    };
  });
}

function additionalMembers(schema, place, context) {
  const additional = readOptional(schema, "additionalProperties", false);
  if (additional === false) {
    return [];
  }
  const type =
    additional === true
      ? UNKNOWN
      : schemaType(additional, at(place, "additionalProperties"), context);
  return [{ indexName: "key", type }];
}

function typedSchema(schema, place, context) {
  if (!Object.hasOwn(schema, "type")) {
    refuse(place, "the schema does not say its type");
  }
  if (schema.type === "array") {
    return arrayType(schema, place, context);
  }
  if (schema.type === "object") {
    return objectType(schema, place, context);
  }
  const scalar = SCALARS.get(schema.type);
  if (scalar === undefined) {
    refuse(at(place, "type"), "this type is not supported");
  }
  refuseUnknownKeys(schema, place, KEYWORDS_WITHOUT_EFFECT, TYPE_KEYS);
  return text(scalar.text);
}

export function schemaType(value, place, context) {
  const schema = readObject(value, place);
  const form = FORMS.find(({ keyword }) => Object.hasOwn(schema, keyword));
  if (form === undefined) {
    return typedSchema(schema, place, context);
  }
  refuseUnknownKeys(schema, place, KEYWORDS_WITHOUT_EFFECT, form.keys);
  return form.read(schema, place, context);
}
