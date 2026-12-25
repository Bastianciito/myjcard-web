import { currentUsername } from "@/lib/auth";
import { messages } from "@/messages/es";

import { LogoutButton } from "./logout-button";

export default async function HomePage() {
  const username = await currentUsername();
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-6 px-6">
      <h1 className="text-4xl font-semibold tracking-tight">
        {messages.home.heading}
      </h1>
      <p className="text-lg text-muted-foreground">{messages.home.lead}</p>
      <p>{messages.home.signedInAs(username)}</p>
      <LogoutButton />
    </main>
  );
}
