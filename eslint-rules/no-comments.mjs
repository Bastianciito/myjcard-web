const RULE_NAME = String.raw`[\w@/-]+`;

const ALLOWED_PRAGMAS = [
  new RegExp(
    String.raw`^ eslint-disable-next-line ${RULE_NAME}(?:, ${RULE_NAME})* -- \S.*$`,
  ),
  /^ @ts-expect-error \S.*$/,
];

function isAllowed(comment) {
  if (comment.type === "Shebang") {
    return true;
  }
  return (
    comment.type === "Line" &&
    ALLOWED_PRAGMAS.some((pragma) => pragma.test(comment.value))
  );
}

const noComments = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow comments and JSDoc; only one-line eslint-disable-next-line or @ts-expect-error pragmas with a reason, and the shebang.",
    },
    schema: [],
    messages: {
      comment:
        "Comments are not allowed. Use names, types and tests instead; only a one-line tool pragma with a reason is accepted.",
    },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (!isAllowed(comment)) {
            context.report({ loc: comment.loc, messageId: "comment" });
          }
        }
      },
    };
  },
};

export default noComments;
