export function at(place, key) {
  const segment = String(key).replaceAll("~", "~0").replaceAll("/", "~1");
  return `${place}/${segment}`;
}

export function refuse(place, problem) {
  throw new Error(`${JSON.stringify(place)}: ${problem}`);
}

export function readObject(value, place) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    refuse(place, "expected an object");
  }
  return value;
}

export function readList(value, place) {
  if (!Array.isArray(value) || value.length === 0) {
    refuse(place, "expected a list with at least one item");
  }
  return value;
}

export function readOptional(object, key, fallback) {
  return Object.hasOwn(object, key) ? object[key] : fallback;
}

export function readFlag(object, key, place) {
  const value = readOptional(object, key, false);
  if (typeof value !== "boolean") {
    refuse(at(place, key), "expected true or false");
  }
  return value;
}

export function readRequired(object, key, place) {
  if (!Object.hasOwn(object, key)) {
    refuse(place, `${JSON.stringify(key)} is missing`);
  }
  return object[key];
}

export function refuseUnknownKeys(object, place, ...knownKeys) {
  for (const key of Object.keys(object)) {
    if (!knownKeys.some((known) => known.has(key))) {
      refuse(at(place, key), "this part of OpenAPI is not supported");
    }
  }
}
