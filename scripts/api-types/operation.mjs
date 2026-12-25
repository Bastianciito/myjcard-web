import { keyText } from "./layout.mjs";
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
import { NEVER, objectOrEmpty, schemaType, UNKNOWN } from "./schema.mjs";

const PARAMETER_PLACES = ["query", "header", "path", "cookie"];
const PLACEHOLDER = /\{([^{}]*)\}/g;
const PATH_PARAMETER_NAME = /^\w+$/;
const MEDIA_TYPE = /^[\w.+*-]+\/[\w.+*-]+$/;
const STATUS = /^(?:[1-5]\d\d|[1-5]XX|default)$/;
const WHOLE_NUMBER = /^\d+$/;

const OPERATION_KEYS = new Set(["parameters", "requestBody", "responses"]);
const OPERATION_KEYS_WITHOUT_EFFECT = new Set([
  "deprecated",
  "description",
  "externalDocs",
  "operationId",
  "security",
  "summary",
  "tags",
]);
const PARAMETER_KEYS = new Set(["in", "name", "required", "schema"]);
const HEADER_KEYS = new Set(["required", "schema"]);
const VALUE_KEYS_WITHOUT_EFFECT = new Set([
  "deprecated",
  "description",
  "example",
  "examples",
]);
const BODY_KEYS = new Set(["content", "description", "required"]);
const MEDIA_KEYS = new Set(["schema"]);
const RESPONSE_KEYS = new Set(["content", "description", "headers"]);

function readParameter(value, place, context) {
  const parameter = readObject(value, place);
  refuseUnknownKeys(
    parameter,
    place,
    PARAMETER_KEYS,
    VALUE_KEYS_WITHOUT_EFFECT,
  );
  const name = readRequired(parameter, "name", place);
  const location = readRequired(parameter, "in", place);
  if (typeof name !== "string" || !PARAMETER_PLACES.includes(location)) {
    refuse(place, "needs a name and a known place");
  }
  const isRequired = readFlag(parameter, "required", place);
  if (location === "path" && !isRequired) {
    refuse(place, "a path parameter must be required");
  }
  const schema = readRequired(parameter, "schema", place);
  return {
    name,
    location,
    isOptional: !isRequired,
    type: schemaType(schema, at(place, "schema"), context),
  };
}

function checkPathParameters(path, names, place) {
  const placeholders = [...path.matchAll(PLACEHOLDER)].map(([, name]) => name);
  const isUsable =
    placeholders.every((name) => PATH_PARAMETER_NAME.test(name)) &&
    !/[{}]/.test(path.replaceAll(PLACEHOLDER, ""));
  const expected = new Set(placeholders);
  if (
    !isUsable ||
    expected.size !== placeholders.length ||
    expected.symmetricDifference(new Set(names)).size > 0
  ) {
    refuse(place, "the path parameters do not match the path");
  }
}

function parametersType(parameters) {
  const members = PARAMETER_PLACES.map((location) => {
    const own = parameters.filter((one) => one.location === location);
    return {
      key: location,
      isOptional: own.every(({ isOptional }) => isOptional),
      type:
        own.length === 0
          ? NEVER
          : objectOrEmpty(
              own.map(({ name, isOptional, type }) => ({
                key: keyText(name),
                isOptional,
                type,
              })),
            ),
    };
  });
  return objectOrEmpty(members);
}

export const NO_PARAMETERS = parametersType([]);

function readParameters(operation, path, place, context) {
  const listPlace = at(place, "parameters");
  const list = readOptional(operation, "parameters", []);
  if (!Array.isArray(list)) {
    refuse(listPlace, "expected a list");
  }
  const parameters = list.map((parameter, index) =>
    readParameter(parameter, at(listPlace, index), context),
  );
  const names = parameters.map(({ location, name }) => `${location} ${name}`);
  if (new Set(names).size !== names.length) {
    refuse(listPlace, "a parameter is repeated");
  }
  const inPath = parameters.filter(({ location }) => location === "path");
  checkPathParameters(
    path,
    inPath.map(({ name }) => name),
    place,
  );
  return parametersType(parameters);
}

function contentType(value, place, context) {
  const content = Object.entries(readObject(value, place));
  readList(content, place);
  return objectOrEmpty(
    content.map(([mediaType, value]) => {
      const mediaPlace = at(place, mediaType);
      if (!MEDIA_TYPE.test(mediaType)) {
        refuse(mediaPlace, "expected a media type");
      }
      const media = readObject(value, mediaPlace);
      refuseUnknownKeys(
        media,
        mediaPlace,
        MEDIA_KEYS,
        VALUE_KEYS_WITHOUT_EFFECT,
      );
      const schema = readRequired(media, "schema", mediaPlace);
      return {
        key: keyText(mediaType),
        type: schemaType(schema, at(mediaPlace, "schema"), context),
      };
    }),
  );
}

function bodyMember(operation, place, context) {
  if (!Object.hasOwn(operation, "requestBody")) {
    return { key: "requestBody", isOptional: true, type: NEVER };
  }
  const bodyPlace = at(place, "requestBody");
  const body = readObject(operation.requestBody, bodyPlace);
  refuseUnknownKeys(body, bodyPlace, BODY_KEYS);
  const content = readRequired(body, "content", bodyPlace);
  const type = contentType(content, at(bodyPlace, "content"), context);
  return {
    key: "requestBody",
    isOptional: !readFlag(body, "required", bodyPlace),
    type: objectOrEmpty([{ key: "content", type }]),
  };
}

function headersType(response, place, context) {
  const headersPlace = at(place, "headers");
  const headers = Object.entries(
    readObject(readOptional(response, "headers", {}), headersPlace),
  ).map(([name, value]) => {
    const headerPlace = at(headersPlace, name);
    const header = readObject(value, headerPlace);
    refuseUnknownKeys(
      header,
      headerPlace,
      HEADER_KEYS,
      VALUE_KEYS_WITHOUT_EFFECT,
    );
    const schema = readRequired(header, "schema", headerPlace);
    return {
      key: keyText(name),
      isOptional: !readFlag(header, "required", headerPlace),
      type: schemaType(schema, at(headerPlace, "schema"), context),
    };
  });
  return objectOrEmpty([...headers, { indexName: "name", type: UNKNOWN }]);
}

function responseType(value, place, context) {
  const response = readObject(value, place);
  refuseUnknownKeys(response, place, RESPONSE_KEYS);
  const content = Object.hasOwn(response, "content")
    ? {
        key: "content",
        type: contentType(response.content, at(place, "content"), context),
      }
    : { key: "content", isOptional: true, type: NEVER };
  return objectOrEmpty([
    { key: "headers", type: headersType(response, place, context) },
    content,
  ]);
}

function responsesType(operation, place, context) {
  const responsesPlace = at(place, "responses");
  const responses = Object.entries(
    readObject(readRequired(operation, "responses", place), responsesPlace),
  );
  readList(responses, responsesPlace);
  return objectOrEmpty(
    responses.map(([status, response]) => {
      const responsePlace = at(responsesPlace, status);
      if (!STATUS.test(status)) {
        refuse(responsePlace, "expected an HTTP status");
      }
      return {
        key: WHOLE_NUMBER.test(status) ? status : keyText(status),
        type: responseType(response, responsePlace, context),
      };
    }),
  );
}

function requestContext(context) {
  return { ...context, references: context.requested, isReceived: false };
}

function responseContext(context) {
  return { ...context, references: context.received, isReceived: true };
}

export function operationType(value, path, place, context) {
  const operation = readObject(value, place);
  refuseUnknownKeys(
    operation,
    place,
    OPERATION_KEYS,
    OPERATION_KEYS_WITHOUT_EFFECT,
  );
  return objectOrEmpty([
    {
      key: "parameters",
      type: readParameters(operation, path, place, requestContext(context)),
    },
    bodyMember(operation, place, requestContext(context)),
    {
      key: "responses",
      type: responsesType(operation, place, responseContext(context)),
    },
  ]);
}
