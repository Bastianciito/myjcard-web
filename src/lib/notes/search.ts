const MAX_CHARS = 500;
const MAX_CONDITIONS = 20;
const WORD = /(?:"[^"]*"|[^\s"])+/g;
const WITHOUT_TEXT = /^-?(?:"")*$/;

export function searchExcess(
  q: string,
  faultAt: number | undefined,
): "length" | "conditions" | undefined {
  if ([...q].length > MAX_CHARS) {
    return "length";
  }
  const words = Array.from(q.matchAll(WORD));
  const place = words.findIndex(
    ({ index }) => [...q.slice(0, index)].length === faultAt,
  );
  const isCondition = !WITHOUT_TEXT.test(words[place]?.[0] ?? "");
  return place >= MAX_CONDITIONS && isCondition ? "conditions" : undefined;
}
