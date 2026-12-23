import {
  argumentsAfterThis,
  boundArguments,
  propertyName,
  unwrap,
  variableOf,
} from "./logger-recognition.mjs";

const OBJECT_NODES = new Set([
  "ArrayExpression",
  "NewExpression",
  "ObjectExpression",
]);
const UNKNOWN_ARGUMENTS = [{ type: "SpreadElement" }];

function appliedArguments([target, list]) {
  if (target?.type === "SpreadElement") {
    return UNKNOWN_ARGUMENTS;
  }
  if (list === undefined) {
    return [];
  }
  const node = list.type === "SpreadElement" ? list : unwrap(list);
  return node.type === "ArrayExpression"
    ? node.elements.filter((element) => element !== null)
    : UNKNOWN_ARGUMENTS;
}

const INDIRECT_ARGUMENTS = new Map([
  ["apply", appliedArguments],
  ["bind", argumentsAfterThis],
  ["call", argumentsAfterThis],
]);

function loggedArguments(node, sourceCode) {
  const context = { sourceCode, visited: new Set() };
  const callee = unwrap(node.callee);
  const direct = boundArguments(callee, context);
  if (direct !== undefined) {
    return [...direct, ...node.arguments];
  }
  const indirect =
    callee.type === "MemberExpression" &&
    INDIRECT_ARGUMENTS.get(propertyName(callee));
  const bound = indirect && boundArguments(callee.object, context);
  return bound ? [...bound, ...indirect(node.arguments)] : [];
}

function isStaticString(argument) {
  const node = unwrap(argument);
  return (
    (node.type === "Literal" && typeof node.value === "string") ||
    (node.type === "TemplateLiteral" && node.expressions.length === 0)
  );
}

function constantValue(argument, sourceCode) {
  const node = unwrap(argument);
  if (node.type !== "Identifier") {
    return node;
  }
  const [definition] = variableOf(node, sourceCode)?.defs ?? [];
  const isConstant =
    definition?.parent?.kind === "const" &&
    definition.node.id.type === "Identifier" &&
    definition.node.init;
  return isConstant ? unwrap(definition.node.init) : node;
}

function isFieldsThenEvent([fields, event], sourceCode) {
  const first = constantValue(fields, sourceCode);
  const second = constantValue(event, sourceCode);
  const isText =
    (first.type === "Literal" && first.value !== null) ||
    first.type === "TemplateLiteral" ||
    first.type === "BinaryExpression";
  return !isText && (OBJECT_NODES.has(first.type) || isStaticString(second));
}

function interpolates(callArguments, sourceCode) {
  if (callArguments.some((argument) => argument.type === "SpreadElement")) {
    return true;
  }
  if (callArguments.length < 2) {
    return false;
  }
  return (
    callArguments.length > 2 || !isFieldsThenEvent(callArguments, sourceCode)
  );
}

const noLoggerInterpolation = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow printf-style interpolation arguments in logger calls; redaction works by field name and cannot see them.",
    },
    schema: [],
    messages: {
      interpolation:
        "Logger calls take an event, or fields and then a literal event. Put values in the fields object, where redaction can see their names.",
    },
  },
  create({ report, sourceCode }) {
    return {
      CallExpression(node) {
        if (interpolates(loggedArguments(node, sourceCode), sourceCode)) {
          report({ node, messageId: "interpolation" });
        }
      },
    };
  },
};

export default noLoggerInterpolation;
