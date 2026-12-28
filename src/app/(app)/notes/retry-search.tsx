"use client";

import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { messages } from "@/messages/es";

export function RetrySearch() {
  const router = useRouter();
  return (
    <Button variant="outline" onClick={() => router.refresh()}>
      {messages.common.retry}
    </Button>
  );
}
