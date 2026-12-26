import type { Metadata } from "next";

import { apiClient } from "@/lib/api/client";
import { allDecks, required } from "@/lib/api/lists";
import { attempt } from "@/lib/api/outcome";
import { messages } from "@/messages/es";

import { DeckManager } from "./deck-manager";

export const metadata: Metadata = { title: messages.decks.title };

export default async function DecksPage() {
  const [decks, stats] = await Promise.all([
    allDecks(),
    attempt(() => apiClient().GET("/api/v1/decks/stats")),
  ]);
  return (
    <DeckManager
      decks={required(decks, "the decks")}
      stats={required(stats, "the deck counters").items}
    />
  );
}
