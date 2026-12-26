import { useEffect, useRef, type RefObject } from "react";

export type Opener = {
  element: HTMLElement;
  substituteId?: string;
};

export function useReturnFocus(
  isOpen: boolean,
  lastResort: RefObject<HTMLElement | null>,
  content: unknown,
) {
  const opener = useRef<Opener>(undefined);
  const wasOpen = useRef(false);

  useEffect(() => {
    const isClosing = wasOpen.current && !isOpen;
    wasOpen.current = isOpen;
    if (isOpen || opener.current === undefined) {
      return;
    }
    const { element, substituteId } = opener.current;
    const isGone = !element.isConnected;
    if (!isClosing && !(isGone && document.activeElement === document.body)) {
      return;
    }
    const substitute =
      substituteId === undefined ? null : document.getElementById(substituteId);
    (isGone ? (substitute ?? lastResort.current) : element)?.focus();
  }, [isOpen, lastResort, content]);

  return (next: Opener) => {
    opener.current = next;
  };
}
