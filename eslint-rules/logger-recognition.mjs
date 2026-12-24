const LEVEL_METHODS = new Set([
  "trace",
  "debug",
  "info",
  "warn",
  "error",
  "fatal",
  "silent",
]);
const LOGGER_NAME =
  /^_*log(?:ger)?$|[a-z\d_]Log(?:ger)?$|_log(?:ger)?$|^(?:\w*_)?LOG(?:GER)?$/;
const FACTORY_NAME = /Logger$/;
const LOGGER_TYPES = new Set(["Logger", "BaseLogger"]);
const TRANSPARENT_NODES = new Map([
  ["AwaitExpression", "argument"],
  ["ChainExpression", "expression"],
  ["TSAsExpression", "expression"],
  ["TSNonNullExpression", "expression"],
  ["TSSatisfiesExpression", "expression"],
  ["TSTypeAssertion", "expression"],
]);
const FIELD_NODES = new Set(["AccessorProperty", "PropertyDefinition"]);

export function unwrap(node) {
  const inner = TRANSPARENT_NODES.get(node.type);
  return inner === undefined ? node : unwrap(node[inner]);
}

export function variableOf(identifier, sourceCode) {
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

export function keyName({ computed, key }) {
  if (!computed && key.type !== "Literal") {
    return key.name;
  }
  return key.type === "Literal" ? String(key.value) : undefined;
}

export function propertyName({ computed, property }) {
  return keyName({ computed, key: property });
}

function isLoggerName(name) {
  return name !== undefined && LOGGER_NAME.test(name);
}

function isFactoryName(name) {
  return name === "pino" || (name !== undefined && FACTORY_NAME.test(name));
}

function isLevelName(name) {
  return LEVEL_METHODS.has(name);
}

function entering(context, item) {
  return { ...context, visited: new Set([...context.visited, item]) };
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

function namesOf(identifier, { sourceCode }) {
  const definitions = variableOf(identifier, sourceCode)?.defs ?? [];
  const imported = definitions
    .filter(({ type }) => type === "ImportBinding")
    .map(({ node }) => importedName(node));
  return [identifier.name, ...imported];
}

function isLoggerType(annotation, context) {
  switch (annotation?.type) {
    case "TSTypeAnnotation":
      return isLoggerType(annotation.typeAnnotation, context);
    case "TSIntersectionType":
    case "TSUnionType":
      return annotation.types.some((type) => isLoggerType(type, context));
    case "TSTypeReference": {
      const { typeName } = annotation;
      const names =
        typeName.type === "Identifier"
          ? namesOf(typeName, context)
          : [typeName.right?.name];
      return names.some((name) => LOGGER_TYPES.has(name));
    }
    default:
      return false;
  }
}

function annotationAt(annotation, path) {
  const [name, ...rest] = path;
  if (name === undefined) {
    return annotation;
  }
  const type = annotation?.typeAnnotation;
  const members = type?.type === "TSTypeLiteral" ? type.members : [];
  const member = members.find(
    (candidate) =>
      candidate.type === "TSPropertySignature" && keyName(candidate) === name,
  );
  return annotationAt(member?.typeAnnotation, member ? rest : []);
}

function sourceOf(target) {
  const { parent } = target;
  if (parent.type === "VariableDeclarator" && parent.id === target) {
    return parent.init ?? undefined;
  }
  const isAssigned =
    parent.type === "AssignmentExpression" && parent.left === target;
  return isAssigned ? parent.right : undefined;
}

function bindingOf(identifier) {
  const path = [];
  const defaults = [];
  let target = identifier;
  let annotation = identifier.typeAnnotation;
  for (;;) {
    const { parent } = target;
    if (parent.type === "AssignmentPattern" && parent.left === target) {
      if (path.length === 0) {
        defaults.push(parent.right);
      }
      target = parent;
    } else if (
      parent.type === "Property" &&
      parent.value === target &&
      parent.parent.type === "ObjectPattern"
    ) {
      path.unshift(keyName(parent));
      target = parent.parent;
      annotation = target.typeAnnotation;
    } else {
      const source = sourceOf(target);
      const values = path.length === 0 && source ? [source] : [];
      return { annotation, path, source, values: [...defaults, ...values] };
    }
  }
}

function bindingsOf(variable) {
  const identifiers = new Set([
    ...variable.defs.map(({ name }) => name),
    ...variable.references
      .filter((reference) => reference.isWrite())
      .map(({ identifier }) => identifier),
  ]);
  return [...identifiers].map(bindingOf);
}

function bindsLogger({ annotation, path, values }, context) {
  return (
    isLoggerName(path.at(-1)) ||
    isLoggerType(annotationAt(annotation, path), context) ||
    values.some((value) => isLogger(value, context))
  );
}

function bindsLevelMethod({ annotation, path, source }, context) {
  if (!isLevelName(path.at(-1))) {
    return false;
  }
  const owner = path.slice(0, -1);
  return (
    isLoggerName(owner.at(-1)) ||
    isLoggerType(annotationAt(annotation, owner), context) ||
    (owner.length === 0 && source !== undefined && isLogger(source, context))
  );
}

function isLoggerVariable(variable, context) {
  return (
    !context.visited.has(variable) &&
    bindingsOf(variable).some((binding) =>
      bindsLogger(binding, entering(context, variable)),
    )
  );
}

function enclosingClassBody(node) {
  let current = node;
  while (current && current.type !== "ClassBody") {
    current = current.parent;
  }
  return current?.body ?? [];
}

function parameterProperties(members) {
  return members
    .filter(({ kind }) => kind === "constructor")
    .flatMap(({ value }) => value.params)
    .filter(({ type }) => type === "TSParameterProperty")
    .map(({ parameter }) =>
      parameter.type === "AssignmentPattern" ? parameter.left : parameter,
    );
}

function isLoggerField(member, context) {
  const name = propertyName(member);
  const isPrivate = member.property.type === "PrivateIdentifier";
  const members = enclosingClassBody(member);
  const isField = members.some(
    (field) =>
      FIELD_NODES.has(field.type) &&
      !context.visited.has(field) &&
      keyName(field) === name &&
      (field.key.type === "PrivateIdentifier") === isPrivate &&
      (isLoggerType(field.typeAnnotation, context) ||
        (field.value && isLogger(field.value, entering(context, field)))),
  );
  return (
    isField ||
    (!isPrivate &&
      parameterProperties(members).some(
        (parameter) =>
          parameter.name === name &&
          isLoggerType(parameter.typeAnnotation, context),
      ))
  );
}

function isLoggerCall(callee, context) {
  const node = unwrap(callee);
  if (node.type === "MemberExpression") {
    const name = propertyName(node);
    return name === "child"
      ? isLogger(node.object, context)
      : isFactoryName(name);
  }
  return (
    node.type === "Identifier" && namesOf(node, context).some(isFactoryName)
  );
}

export function isLogger(expression, context) {
  const node = unwrap(expression);
  switch (node.type) {
    case "Identifier": {
      const variable = variableOf(node, context.sourceCode);
      return (
        namesOf(node, context).some(isLoggerName) ||
        (variable !== undefined && isLoggerVariable(variable, context))
      );
    }
    case "MemberExpression":
      return (
        isLoggerName(propertyName(node)) ||
        (node.object.type === "ThisExpression" && isLoggerField(node, context))
      );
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

function firstDefined(items, find) {
  for (const item of items) {
    const found = find(item);
    if (found !== undefined) {
      return found;
    }
  }
  return undefined;
}

function boundArgumentsOfVariable(identifier, context) {
  const variable = variableOf(identifier, context.sourceCode);
  if (variable === undefined || context.visited.has(variable)) {
    return undefined;
  }
  const next = entering(context, variable);
  return firstDefined(bindingsOf(variable), (binding) =>
    bindsLevelMethod(binding, next)
      ? []
      : firstDefined(binding.values, (value) => boundArguments(value, next)),
  );
}

export function argumentsAfterThis(callArguments) {
  return callArguments[0]?.type === "SpreadElement"
    ? callArguments
    : callArguments.slice(1);
}

export function boundArguments(expression, context) {
  const node = unwrap(expression);
  switch (node.type) {
    case "Identifier":
      return boundArgumentsOfVariable(node, context);
    case "MemberExpression": {
      const name = propertyName(node);
      const isLevel = name === undefined || isLevelName(name);
      return isLevel && isLogger(node.object, context) ? [] : undefined;
    }
    case "CallExpression": {
      const callee = unwrap(node.callee);
      if (
        callee.type !== "MemberExpression" ||
        propertyName(callee) !== "bind"
      ) {
        return undefined;
      }
      const bound = boundArguments(callee.object, context);
      return bound && [...bound, ...argumentsAfterThis(node.arguments)];
    }
    case "ConditionalExpression":
      return firstDefined([node.consequent, node.alternate], (branch) =>
        boundArguments(branch, context),
      );
    case "LogicalExpression":
      return firstDefined([node.left, node.right], (side) =>
        boundArguments(side, context),
      );
    default:
      return undefined;
  }
}
