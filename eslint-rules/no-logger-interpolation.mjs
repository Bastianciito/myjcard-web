const LEVEL_METHODS = new Set([
  "trace",
  "debug",
  "info",
  "warn",
  "error",
  "fatal",
  "silent",
]);
const LOGGER_NAME = /^_*log$|^_*logger$|[a-z\d_]Log(?:ger)?$|_log(?:ger)?$/;
const LOGGER_TYPES = new Set(["Logger", "BaseLogger"]);
const LOGGER_FACTORIES = new Set(["createLogger", "pino"]);
const TRANSPARENT_NODES = new Set([
  "ChainExpression",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
]);
const OBJECT_NODES = new Set([
  "ArrayExpression",
  "NewExpression",
  "ObjectExpression",
]);

function unwrap(node) {
  return TRANSPARENT_NODES.has(node.type) ? unwrap(node.expression) : node;
}

function propertyName(member) {
  const { computed, property } = member;
  if (!computed) {
    return property.name;
  }
  return property.type === "Literal" ? String(property.value) : undefined;
}

function variableOf(identifier, sourceCode) {
  let scope = sourceCode.getScope(identifier);
  while (scope !== null) {
    const variable = scope.set.get(identifier.name);
    if (variable !== undefined) {
      return variable;
    }
    scope = scope.upper;
  }
  return undefined;
}

function hasLoggerType(identifier) {
  const typeName = identifier.typeAnnotation?.typeAnnotation?.typeName;
  const name = typeName?.type === "TSQualifiedName" ? typeName.right : typeName;
  return LOGGER_TYPES.has(name?.name);
}

function destructuredName(pattern, name) {
  const property = pattern.properties.find(({ value }) => {
    const target = value?.type === "AssignmentPattern" ? value.left : value;
    return target?.name === name;
  });
  return property?.key?.name;
}

function importedName(specifier) {
  if (specifier.type === "ImportSpecifier") {
    return specifier.imported.name;
  }
  const isDefaultPino =
    specifier.type === "ImportDefaultSpecifier" &&
    specifier.parent.source.value === "pino";
  return isDefaultPino ? "pino" : undefined;
}

function originalName(definition) {
  if (definition.type === "ImportBinding") {
    return importedName(definition.node);
  }
  const pattern = definition.node.id;
  return pattern?.type === "ObjectPattern"
    ? destructuredName(pattern, definition.name.name)
    : undefined;
}

function assignedValues(variable) {
  return variable.references
    .filter(({ identifier, writeExpr }) => {
      const { id, left } = identifier.parent;
      return writeExpr && (id === identifier || left === identifier);
    })
    .map(({ writeExpr }) => writeExpr);
}

function isLoggerVariable(variable, context) {
  if (context.visited.has(variable)) {
    return false;
  }
  const next = { ...context, visited: new Set([...context.visited, variable]) };
  return (
    variable.defs.some(
      (definition) =>
        hasLoggerType(definition.name) ||
        LOGGER_NAME.test(originalName(definition) ?? ""),
    ) || assignedValues(variable).some((value) => isLogger(value, next))
  );
}

function isFactory(callee, { sourceCode }) {
  const node = unwrap(callee);
  if (node.type === "MemberExpression") {
    return LOGGER_FACTORIES.has(propertyName(node));
  }
  if (node.type !== "Identifier") {
    return false;
  }
  const definitions = variableOf(node, sourceCode)?.defs ?? [];
  return [node.name, ...definitions.map(originalName)].some((name) =>
    LOGGER_FACTORIES.has(name),
  );
}

function isLoggerCall(callee, context) {
  const node = unwrap(callee);
  const isChild =
    node.type === "MemberExpression" && propertyName(node) === "child";
  return isChild ? isLogger(node.object, context) : isFactory(node, context);
}

function isLogger(expression, context) {
  const node = unwrap(expression);
  switch (node.type) {
    case "Identifier": {
      const variable = variableOf(node, context.sourceCode);
      return (
        LOGGER_NAME.test(node.name) ||
        (variable !== undefined && isLoggerVariable(variable, context))
      );
    }
    case "MemberExpression":
      return LOGGER_NAME.test(propertyName(node) ?? "");
    case "CallExpression":
      return isLoggerCall(node.callee, context);
    case "ConditionalExpression":
      return [node.consequent, node.alternate].some((branch) =>
        isLogger(branch, context),
      );
    case "LogicalExpression":
      return [node.left, node.right].some((side) => isLogger(side, context));
    default:
      return false;
  }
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

function isLevelMethod(member) {
  const name = propertyName(member);
  return name === undefined || LEVEL_METHODS.has(name);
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
        const callee = unwrap(node.callee);
        if (
          callee.type === "MemberExpression" &&
          isLevelMethod(callee) &&
          isLogger(callee.object, { sourceCode, visited: new Set() }) &&
          interpolates(node.arguments, sourceCode)
        ) {
          report({ node, messageId: "interpolation" });
        }
      },
    };
  },
};

export default noLoggerInterpolation;
