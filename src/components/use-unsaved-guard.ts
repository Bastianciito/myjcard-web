import { useEffect } from "react";

import {
  confirmLeave,
  holdsUnsaved,
  holdUnsaved,
  onTraversal,
  releaseUnsaved,
} from "@/lib/unsaved";

type History = { currentEntry: { index: number } | null };

function entryIndex(): number | undefined {
  return (window as unknown as { navigation?: History }).navigation
    ?.currentEntry?.index;
}

function leavesThePage(event: MouseEvent): boolean {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return false;
  }
  const link = (event.target as Element).closest?.("a[href]");
  if (!(link instanceof HTMLAnchorElement) || link.hasAttribute("download")) {
    return false;
  }
  if (link.target !== "" && link.target !== "_self") {
    return false;
  }
  const to = new URL(link.href);
  return (
    to.origin === window.location.origin &&
    to.pathname + to.search !==
      window.location.pathname + window.location.search
  );
}

export function useUnsavedGuard(isDirty: boolean): void {
  useEffect(() => {
    if (!isDirty) {
      return;
    }
    holdUnsaved();
    const openedAt = entryIndex();
    const openedUrl = window.location.href;
    const openedState: unknown = window.history.state;
    let isReturning = false;

    function beforeUnload(event: BeforeUnloadEvent) {
      if (holdsUnsaved()) {
        event.preventDefault();
      }
    }

    function click(event: MouseEvent) {
      if (!holdsUnsaved() || !leavesThePage(event)) {
        return;
      }
      if (confirmLeave()) {
        releaseUnsaved();
      } else {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    function popState(event: PopStateEvent) {
      if (isReturning) {
        isReturning = false;
        event.stopImmediatePropagation();
        return;
      }
      if (!holdsUnsaved()) {
        return;
      }
      if (confirmLeave()) {
        releaseUnsaved();
        return;
      }
      event.stopImmediatePropagation();
      const now = entryIndex();
      if (openedAt === undefined || now === undefined) {
        window.history.pushState(openedState, "", openedUrl);
        return;
      }
      isReturning = true;
      window.history.go(openedAt - now);
    }

    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("click", click, true);
    window.addEventListener("input", holdUnsaved, true);
    window.addEventListener("change", holdUnsaved, true);
    onTraversal(popState);
    return () => {
      releaseUnsaved();
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("click", click, true);
      window.removeEventListener("input", holdUnsaved, true);
      window.removeEventListener("change", holdUnsaved, true);
      onTraversal(undefined);
    };
  }, [isDirty]);
}
