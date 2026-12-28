import { messages } from "@/messages/es";

type Traversal = (event: PopStateEvent) => void;

let isHeld = false;
let changes = 0;
let traversal: Traversal | undefined;
let isWatching = false;

export function watchTraversals(): void {
  if (!isWatching) {
    isWatching = true;
    window.addEventListener("popstate", (event) => traversal?.(event), true);
  }
}

export function onTraversal(handler: Traversal | undefined): void {
  watchTraversals();
  traversal = handler;
}

export function holdsUnsaved(): boolean {
  return isHeld;
}

export function holdUnsaved(): void {
  isHeld = true;
  changes += 1;
}

export function releaseUnsaved(): () => void {
  const wasHeld = isHeld;
  isHeld = false;
  const releasedAt = (changes += 1);
  return () => {
    if (changes === releasedAt) {
      isHeld = wasHeld;
    }
  };
}

export function confirmLeave(): boolean {
  return !isHeld || window.confirm(messages.unsaved.confirm);
}
