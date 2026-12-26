import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DeckCounters } from "@/components/deck-counters";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { allDecks, allPresets, required } from "@/lib/api/lists";
import { attempt } from "@/lib/api/outcome";
import { deckLineage } from "@/lib/decks/tree";
import { deckPagePath, DECKS_PATH, PRESETS_PATH } from "@/lib/paths";
import { messages } from "@/messages/es";

export const metadata: Metadata = { title: messages.deck.title };

type DeckPageProps = { params: Promise<{ id: string }> };

export default async function DeckPage({ params }: DeckPageProps) {
  const { id } = await params;
  const [listed, presets] = await Promise.all([allDecks(), allPresets()]);
  const decks = required(listed, "the decks");
  const deck = decks.find((item) => item.id === id);
  if (deck === undefined) {
    notFound();
  }
  const stats = await attempt(() =>
    apiClient().GET("/api/v1/decks/{deck_id}/stats", {
      params: { path: { deck_id: deck.id } },
    }),
  );
  if (!stats.ok && stats.failure.status === 404) {
    notFound();
  }
  const preset = required(presets, "the presets").find(
    (item) => item.id === deck.preset_id,
  );
  const above = deckLineage(decks, deck.id).slice(0, -1);
  return (
    <main className="mx-auto flex max-w-2xl flex-col items-start gap-6 px-4 py-6">
      <nav aria-label={messages.deck.path}>
        <ol className="flex flex-wrap gap-x-2 text-sm">
          <li className="after:pl-2 after:content-['/']">
            <Link href={DECKS_PATH} className="underline underline-offset-4">
              {messages.decks.heading}
            </Link>
          </li>
          {above.map((item) => (
            <li key={item.id} className="after:pl-2 after:content-['/']">
              <Link
                href={deckPagePath(item.id)}
                className="break-all underline underline-offset-4"
              >
                {item.name}
              </Link>
            </li>
          ))}
          <li aria-current="page" className="break-all">
            {deck.name}
          </li>
        </ol>
      </nav>
      <h1 className="text-3xl font-semibold tracking-tight break-words">
        {deck.name}
      </h1>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">{messages.deck.counters}</h2>
        <DeckCounters counts={required(stats, "the deck counters")} />
      </section>
      {preset && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-medium">{messages.deck.preset}</h2>
          <Link href={PRESETS_PATH} className="underline underline-offset-4">
            {preset.name}
          </Link>
        </section>
      )}
      <div className="flex flex-col items-start gap-2">
        <Button size="lg" disabled aria-describedby="study-unavailable">
          {messages.deck.study}
        </Button>
        <p id="study-unavailable" className="text-sm text-muted-foreground">
          {messages.deck.studyUnavailable}
        </p>
      </div>
    </main>
  );
}
