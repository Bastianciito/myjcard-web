"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";

function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={() => {
        if (!ref.current?.open) {
          onClose();
        }
      }}
      className="m-auto max-h-[90dvh] w-[min(28rem,calc(100%-2rem))] overflow-y-auto rounded-md border bg-background p-5 text-foreground shadow-lg backdrop:bg-black/60"
    >
      <h2 id={titleId} className="mb-4 text-xl font-semibold break-words">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

export { Dialog };
