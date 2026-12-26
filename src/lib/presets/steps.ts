const SECONDS_PER_UNIT = { d: 86400, h: 3600, m: 60, s: 1 } as const;
const UNITS = Object.entries(SECONDS_PER_UNIT);
const STEP = /^(\d+)([smhd])$/;
const SEPARATORS = /[\s,;]+/;

function formatStep(seconds: number): string {
  const [unit, size] = UNITS.find(([, size]) => seconds % size === 0) ?? [
    "s",
    1,
  ];
  return `${seconds / size}${unit}`;
}

export function formatSteps(steps: number[]): string {
  return steps.map(formatStep).join(" ");
}

export function words(text: string): string[] {
  return text.split(SEPARATORS).filter(Boolean);
}

function secondsOf(word: string): number | undefined {
  const match = STEP.exec(word);
  const unit = match?.[2] as keyof typeof SECONDS_PER_UNIT | undefined;
  const seconds =
    unit === undefined ? NaN : Number(match?.[1]) * SECONDS_PER_UNIT[unit];
  return Number.isSafeInteger(seconds) ? seconds : undefined;
}

export function parseSteps(text: string): number[] | undefined {
  const steps = words(text).map(secondsOf);
  return steps.includes(undefined) ? undefined : (steps as number[]);
}
