const STRIPPED_KEYS = new Set(["rules", "linterOptions"]);
const GLOBAL_IGNORE_KEYS = new Set(["ignores", "name", "basePath"]);

function isGlobalIgnore(entry) {
  const keys = Object.keys(entry);
  return (
    keys.includes("ignores") && keys.every((key) => GLOBAL_IGNORE_KEYS.has(key))
  );
}

function stripped(entry) {
  return Object.fromEntries(
    Object.entries(entry).filter(([key]) => !STRIPPED_KEYS.has(key)),
  );
}

function gateEntry(entry) {
  if (isGlobalIgnore(entry)) {
    return [entry];
  }
  const kept = stripped(entry);
  const keys = Object.keys(kept);
  const becameGlobal = keys.every((key) => GLOBAL_IGNORE_KEYS.has(key));
  return becameGlobal ? [] : [kept];
}

export function commentsGate(projectConfig) {
  return [
    ...projectConfig.flatMap(gateEntry),
    {
      rules: { "local/no-comments": "error" },
      linterOptions: {
        reportUnusedDisableDirectives: "off",
        reportUnusedInlineConfigs: "off",
      },
    },
  ];
}
