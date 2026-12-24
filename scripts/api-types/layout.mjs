const PRINT_WIDTH = 80;
const INDENT = 2;
const BARE_NAME = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const NEEDS_ESCAPE = /["\\]|[^ -~]/g;

const LINE = { kind: "line", flat: " " };
const SOFT_LINE = { kind: "line", flat: "" };
const HARD_LINE = { kind: "line", isHard: true };

function group(contents) {
  return { kind: "group", contents, isBroken: hasHardLine(contents) };
}

function indent(contents) {
  return { kind: "indent", contents };
}

function ifBroken(contents) {
  return { kind: "ifBroken", contents };
}

function hasHardLine(doc) {
  if (typeof doc === "string") {
    return false;
  }
  return Array.isArray(doc)
    ? doc.some(hasHardLine)
    : doc.isHard === true ||
        (doc.contents !== undefined && hasHardLine(doc.contents));
}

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

function isNull(type) {
  return type.kind === "text" && type.text === "null";
}

function memberName({ key, indexName, isOptional, isReadonly }) {
  if (indexName !== undefined) {
    const parameter = `${indexName}: string`;
    return group(["[", indent([SOFT_LINE, parameter]), SOFT_LINE, "]"]);
  }
  return `${isReadonly ? "readonly " : ""}${key}${isOptional ? "?" : ""}`;
}

function memberDoc(member) {
  return [memberName(member), ": ", typeDoc(member.type, "member"), ";"];
}

function objectDoc({ members }) {
  if (members.length === 0) {
    return "{}";
  }
  return [
    "{",
    indent(members.map((member) => [HARD_LINE, memberDoc(member)])),
    HARD_LINE,
    "}",
  ];
}

function isHuggedObject({ types }) {
  const objects = types.filter(({ kind }) => kind === "object");
  return (
    objects.length === 1 && types.filter(isNull).length === types.length - 1
  );
}

function unionDoc(union, parent) {
  const needsParentheses = parent === "array" || parent === "intersection";
  const wrap = (doc) => (needsParentheses ? ["(", doc, ")"] : doc);
  if (isHuggedObject(union)) {
    return wrap(
      union.types.map((type, index) => [
        index === 0 ? "" : " | ",
        typeDoc(type, "union"),
      ]),
    );
  }
  const alternatives = group(
    union.types.map((type, index) => [
      index === 0 ? ifBroken("| ") : [LINE, "| "],
      indent(typeDoc(type, "union")),
    ]),
  );
  const contents = indent([SOFT_LINE, alternatives]);
  return wrap(group(needsParentheses ? [contents, SOFT_LINE] : contents));
}

function intersectionDoc({ types }, parent) {
  let isIndented = false;
  const parts = types.map((type, index) => {
    const doc = typeDoc(type, "intersection");
    if (index === 0) {
      return doc;
    }
    const isObject = type.kind === "object";
    const wasObject = types[index - 1].kind === "object";
    if (isObject && wasObject) {
      return [" & ", isIndented ? indent(doc) : doc];
    }
    if (!isObject && !wasObject) {
      return indent([" &", LINE, doc]);
    }
    isIndented ||= index > 1;
    return [" & ", index > 1 ? indent(doc) : doc];
  });
  const doc = group(parts);
  return parent === "member" ? doc : ["(", doc, ")"];
}

function typeDoc(type, parent) {
  switch (type.kind) {
    case "text":
      return type.text;
    case "object":
      return objectDoc(type);
    case "array":
      return [typeDoc(type.item, "array"), "[]"];
    case "union":
      return unionDoc(type, parent);
    case "intersection":
      return intersectionDoc(type, parent);
    default:
      throw new Error(`unknown type node ${type.kind}`);
  }
}

function pushContents(stack, { depth, isFlat, doc }) {
  if (Array.isArray(doc)) {
    for (const part of doc.toReversed()) {
      stack.push({ depth, isFlat, doc: part });
    }
  } else if (doc.kind === "indent") {
    stack.push({ depth: depth + INDENT, isFlat, doc: doc.contents });
  } else if (doc.kind === "ifBroken" && !isFlat) {
    stack.push({ depth, isFlat, doc: doc.contents });
  }
}

function fits(doc, depth, following, width) {
  const waiting = [...following];
  const stack = [{ depth, isFlat: true, doc }];
  let room = width;
  while (room >= 0) {
    const next = stack.pop() ?? waiting.pop();
    if (next === undefined) {
      return true;
    }
    if (typeof next.doc === "string") {
      room -= next.doc.length;
    } else if (next.doc.kind === "line") {
      if (!next.isFlat) {
        return true;
      }
      room -= next.doc.flat.length;
    } else if (next.doc.kind === "group") {
      const isFlat = next.isFlat && !next.doc.isBroken;
      stack.push({ ...next, isFlat, doc: next.doc.contents });
    } else {
      pushContents(stack, next);
    }
  }
  return false;
}

function render(root) {
  const stack = [{ depth: 0, isFlat: false, doc: root }];
  const lines = [];
  let line = "";
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    const { depth, isFlat, doc } = next;
    if (typeof doc === "string") {
      line += doc;
    } else if (doc.kind === "line" && isFlat) {
      line += doc.flat;
    } else if (doc.kind === "line") {
      lines.push(line.trimEnd());
      line = " ".repeat(depth);
    } else if (doc.kind === "group") {
      const room = PRINT_WIDTH - line.length;
      const canBeFlat =
        !doc.isBroken && (isFlat || fits(doc.contents, depth, stack, room));
      stack.push({ depth, isFlat: canBeFlat, doc: doc.contents });
    } else {
      pushContents(stack, next);
    }
  }
  return [...lines, line].join("\n");
}

export function printInterfaces(interfaces) {
  return interfaces
    .map(({ name, type }) =>
      render([`export interface ${name} `, objectDoc(type), HARD_LINE]),
    )
    .join("\n");
}
