import type { ReactNode } from "react";

import { LogoutButton } from "@/app/logout-button";
import { UntilStarted } from "@/components/until-started";
import { currentUser } from "@/lib/auth";
import { messages } from "@/messages/es";

import { AppNav } from "./app-nav";
import { PageUser } from "./page-user";

export default async function AppLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const { id, username } = await currentUser();
  return (
    <>
      <PageUser id={id} />
      <header className="border-b">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <AppNav />
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <p className="break-all text-muted-foreground">
              {messages.session.signedInAs(username)}
            </p>
            <UntilStarted>
              <LogoutButton />
            </UntilStarted>
          </div>
        </div>
      </header>
      {children}
    </>
  );
}
