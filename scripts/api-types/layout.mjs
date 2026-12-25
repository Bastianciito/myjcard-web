const INDENT = "  ";
const BARE_NAME = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const NEEDS_ESCAPE = /["\\]|[^ -~]/g;

export function stringLiteral(value) {
  const escaped = value.replace(
    NEEDS_ESCAPE,
    (unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
  return `"${escaped}"`;
}

export function keyText(name) {
  return BARE_NAME.test(name) ? name : stringLiteral(name);
}

function memberName({ key, indexName, isOptional, isReadonly }) {
  return indexName === undefined
    ? `${isReadonly ? "readonly " : ""}${key}${isOptional ? "?" : ""}`
    : `[${indexName}: string]`;
}

function objectText({ members }, indent) {
  const inner = indent + INDENT;
  const lines = members.map(
    (member) =>
      `${inner}${memberName(member)}: ${typeText(member.type, inner)};\n`,
  );
  return `{\n${lines.join("")}${indent}}`;
}

function groupedText(type, indent) {
  const text = typeText(type, indent);
  return type.kind === "union" || type.kind === "intersection"
    ? `(${text})`
    : text;
}

function joinedText({ types }, separator, indent) {
  return types.map((type) => groupedText(type, indent)).join(separator);
}

function typeText(type, indent) {
  switch (type.kind) {
    case "text":
      return type.text;
    case "object":
      return objectText(type, indent);
    case "array":
      return `${groupedText(type.item, indent)}[]`;
    case "union":
      return joinedText(type, " | ", indent);
    case "intersection":
      return joinedText(type, " & ", indent);
    default:
      throw new Error(`unknown type node ${type.kind}`);
  }
}

export function printInterfaces(interfaces) {
  return interfaces
    .map(({ name, type }) => `export interface ${name} ${typeText(type, "")}\n`)
    .join("\n");
}
