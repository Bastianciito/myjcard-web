import { releaseUnsaved } from "@/lib/unsaved";

export function replacePage(path: string): void {
  releaseUnsaved();
  window.location.replace(path);
}

export function reloadPage(): void {
  window.location.reload();
}
