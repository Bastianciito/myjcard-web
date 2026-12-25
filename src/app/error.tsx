"use client";

import { Button } from "@/components/ui/button";
import { replacePage } from "@/lib/navigation";
import { messages } from "@/messages/es";

export default function ErrorPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-6 px-6">
      <h1 className="text-3xl font-semibold tracking-tight">
        {messages.error.heading}
      </h1>
      <p className="text-muted-foreground">{messages.error.lead}</p>
      <Button
        variant="outline"
        onClick={() => replacePage(window.location.href)}
      >
        {messages.error.retry}
      </Button>
    </main>
  );
}
