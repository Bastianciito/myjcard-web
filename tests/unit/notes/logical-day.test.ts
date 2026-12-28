import { describe, expect, it } from "vitest";

import { logicalDay } from "@/lib/notes/cards";

const studyDay = (instant: string) =>
  logicalDay(new Date(instant), "America/Santiago", 4);

describe("WP-111 AC4 the study day of a buried card", () => {
  it.each([
    ["before the clocks go forward", "2026-09-06T03:59:00Z", "2026-09-05"],
    ["at 03:59 once they have", "2026-09-06T06:59:00Z", "2026-09-05"],
    ["at 04:00 once they have", "2026-09-06T07:00:00Z", "2026-09-06"],
    ["at 03:59 once they go back", "2026-04-05T07:59:00Z", "2026-04-04"],
    ["at 04:00 once they go back", "2026-04-05T08:00:00Z", "2026-04-05"],
    ["on the first of a month", "2026-01-01T06:59:00Z", "2025-12-31"],
  ])("wp111_ac4_the_day_starts_at_its_hour %s", (_, instant, day) => {
    expect(studyDay(instant)).toBe(day);
  });
});
