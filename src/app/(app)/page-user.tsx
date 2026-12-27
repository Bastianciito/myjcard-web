"use client";

import { useLayoutEffect, useState } from "react";

import { setPageUser } from "@/lib/api/page-user";
import { replacePage } from "@/lib/navigation";
import { LOGIN_PATH } from "@/lib/paths";

export function PageUser({ id }: { id: string }) {
  const [openedFor] = useState(id);

  useLayoutEffect(() => {
    setPageUser(openedFor);
  }, [openedFor]);

  useLayoutEffect(() => {
    if (id !== openedFor) {
      replacePage(LOGIN_PATH);
    }
  }, [id, openedFor]);

  return null;
}
