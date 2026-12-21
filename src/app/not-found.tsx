import Link from "next/link";

import { Button } from "@/components/ui/button";
import { messages } from "@/messages/es";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-6 px-6">
      <h1 className="text-3xl font-semibold tracking-tight">
        {messages.notFound.heading}
      </h1>
      <p className="text-muted-foreground">{messages.notFound.lead}</p>
      <Button asChild variant="outline">
        <Link href="/">{messages.notFound.home}</Link>
      </Button>
    </main>
  );
}
