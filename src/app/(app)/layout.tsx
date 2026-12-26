import type { ReactNode } from "react";

import { LogoutButton } from "@/app/logout-button";
import { currentUsername } from "@/lib/auth";
import { messages } from "@/messages/es";

import { AppNav } from "./app-nav";

export default async function AppLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const username = await currentUsername();
  return (
    <>
      <header className="border-b">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <AppNav />
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <p className="break-all text-muted-foreground">
              {messages.session.signedInAs(username)}
            </p>
            <LogoutButton />
          </div>
        </div>
      </header>
      {children}
    </>
  );
}
