"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const never = () => () => {};

export function UntilStarted({ children }: { children: ReactNode }) {
  const hasStarted = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return (
    <fieldset disabled={!hasStarted} className="contents">
      {children}
    </fieldset>
  );
}
