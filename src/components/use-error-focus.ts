import { useEffect } from "react";

import type { NoteErrors } from "@/lib/notes/errors";

export function useErrorFocus(errors: NoteErrors): void {
  useEffect(() => {
    document.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus();
  }, [errors]);
}
