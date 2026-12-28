import { useEffect, useState } from "react";

import { logicalDay } from "@/lib/notes/cards";

const CHECK_EVERY_MS = 60_000;

export function useStudyDay(
  atRender: string,
  timezone: string,
  dayStartHour: number,
): string {
  const [day, setDay] = useState(atRender);
  useEffect(() => {
    const check = () => setDay(logicalDay(new Date(), timezone, dayStartHour));
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [timezone, dayStartHour]);
  return day;
}
