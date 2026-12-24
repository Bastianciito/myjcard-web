import { keyText, printInterfaces } from "./layout.mjs";
import { NO_PARAMETERS, operationType } from "./operation.mjs";
import {
  at,
  readList,
  readObject,
  readOptional,
  readRequired,
  refuse,
  refuseUnknownKeys,
} from "./reading.mjs";
import { NEVER, objectOrEmpty, schemaType } from "./schema.mjs";

const ROOT = "#";
const OPENAPI_VERSION = /^3\.1\.\d+$/;
const METHODS = [
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
];

const DOCUMENT_KEYS = new Set(["openapi", "paths", "components"]);
const DOCUMENT_KEYS_WITHOUT_EFFECT = new Set([
  "externalDocs",
  "info",
  "security",
  "tags",
]);
const COMPONENT_KEYS = new Set(["schemas"]);
const COMPONENT_KEYS_WITHOUT_EFFECT = new Set(["securitySchemes"]);
const PATH_KEYS = new Set(METHODS);
const PATH_KEYS_WITHOUT_EFFECT = new Set(["description", "summary"]);

function pathType(value, path, place, context) {
  const item = readObject(value, place);
  refuseUnknownKeys(item, place, PATH_KEYS, PATH_KEYS_WITHOUT_EFFECT);
  return objectOrEmpty([
    { key: "parameters", type: NO_PARAMETERS },
    ...METHODS.map((method) =>
      Object.hasOwn(item, method)
        ? {
            key: method,
            type: operationType(item[method], path, at(place, method), context),
          }
        : { key: method, isOptional: true, type: NEVER },
    ),
  ]);
}

function pathsType(document, context) {
  const place = at(ROOT, "paths");
  const paths = Object.entries(
    readObject(readRequired(document, "paths", ROOT), place),
  );
  readList(paths, place);
  return objectOrEmpty(
    paths.map(([path, item]) => {
      if (!path.startsWith("/")) {
        refuse(at(place, path), "a path must start with /");
      }
      return {
        key: keyText(path),
        type: pathType(item, path, at(place, path), context),
      };
    }),
  );
}

function readSchemas(document) {
  const place = at(ROOT, "components");
  const components = readObject(
    readOptional(document, "components", {}),
    place,
  );
  refuseUnknownKeys(
    components,
    place,
    COMPONENT_KEYS,
    COMPONENT_KEYS_WITHOUT_EFFECT,
  );
  return readObject(
    readOptional(components, "schemas", {}),
    at(place, "schemas"),
  );
}

function reachedFrom(roots, references) {
  const reached = new Set(roots);
  for (const name of reached) {
    references.get(name).forEach((next) => reached.add(next));
  }
  return reached;
}

function withChoosersRequired(name, { schemas, choosers }) {
  const schema = schemas[name];
  const chosenBy = choosers
    .filter((chooser) => chooser.name === name)
    .map(({ property }) => property);
  return chosenBy.length === 0
    ? schema
    : { ...schema, required: [...(schema.required ?? []), ...chosenBy] };
}

function componentsType(context) {
  const place = `${ROOT}/components/schemas`;
  const names = Object.keys(context.schemas);
  const references = new Map(names.map((name) => [name, new Set()]));
  for (const name of names) {
    schemaType(context.schemas[name], at(place, name), {
      ...context,
      references: references.get(name),
    });
  }
  const requested = reachedFrom(context.requested, references);
  const received = reachedFrom(context.received, references);
  const schemas = names.map((name) => ({
    key: keyText(name),
    type: schemaType(withChoosersRequired(name, context), at(place, name), {
      ...context,
      references: new Set(),
      isReceived: received.has(name) && !requested.has(name),
    }),
  }));
  return objectOrEmpty([{ key: "schemas", type: objectOrEmpty(schemas) }]);
}

export function generateApiTypes(contract) {
  const document = readObject(JSON.parse(contract), ROOT);
  refuseUnknownKeys(
    document,
    ROOT,
    DOCUMENT_KEYS,
    DOCUMENT_KEYS_WITHOUT_EFFECT,
  );
  if (!OPENAPI_VERSION.test(readRequired(document, "openapi", ROOT))) {
    refuse(at(ROOT, "openapi"), "expected OpenAPI 3.1");
  }
  const context = {
    schemas: readSchemas(document),
    choosers: [],
    requested: new Set(),
    received: new Set(),
  };
  return printInterfaces([
    { name: "paths", type: pathsType(document, context) },
    { name: "components", type: componentsType(context) },
  ]);
}
