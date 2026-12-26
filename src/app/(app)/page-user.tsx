"use client";

import { useLayoutEffect, useState } from "react";

import { setPageUser } from "@/lib/api/page-user";

export function PageUser({ id }: { id: string }) {
  const [openedFor] = useState(id);

  useLayoutEffect(() => {
    setPageUser(openedFor);
  }, [openedFor]);

  return null;
}
