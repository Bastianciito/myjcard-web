import Link from "next/link";

import { Button } from "@/components/ui/button";
import { messages } from "@/messages/es";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-6 px-6">
      <h1 className="text-4xl font-semibold tracking-tight">
        {messages.home.heading}
      </h1>
      <p className="text-lg text-muted-foreground">{messages.home.lead}</p>
      <Button asChild size="lg">
        <Link href="/login">{messages.home.signIn}</Link>
      </Button>
    </main>
  );
}
