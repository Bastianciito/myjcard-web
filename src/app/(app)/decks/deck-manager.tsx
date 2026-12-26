"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { Deck } from "@/lib/api/lists";
import type { components } from "@/lib/api/schema";
import { deckTree } from "@/lib/decks/tree";
import { messages } from "@/messages/es";

import { DeleteDeck, MoveDeck, NewDeck, RenameDeck } from "./deck-dialogs";
import { DeckBranch, type DeckAction } from "./deck-tree";

type DeckStatsItem = components["schemas"]["DeckStatsItem"];

export function DeckManager({
  decks,
  stats,
}: {
  decks: Deck[];
  stats: DeckStatsItem[];
}) {
  const router = useRouter();
  const [action, setAction] = useState<DeckAction>();
  const [deletions, setDeletions] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (deletions > 0) {
      heading.current?.focus();
    }
  }, [deletions]);

  function close() {
    setAction(undefined);
  }

  function done() {
    router.refresh();
    close();
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-3xl font-semibold tracking-tight"
        >
          {messages.decks.heading}
        </h1>
        <Button onClick={() => setAction({ kind: "create" })}>
          {messages.decks.create}
        </Button>
      </div>
      {decks.length === 0 ? (
        <p className="text-muted-foreground">{messages.decks.empty}</p>
      ) : (
        <DeckBranch
          nodes={deckTree(decks)}
          counts={new Map(stats.map((item) => [item.deck_id, item]))}
          onAction={setAction}
        />
      )}
      {action?.kind === "create" && (
        <NewDeck parent={action.deck} onDone={done} onClose={close} />
      )}
      {action?.kind === "rename" && (
        <RenameDeck
          deck={action.deck}
          decks={decks}
          onDone={done}
          onClose={close}
        />
      )}
      {action?.kind === "move" && (
        <MoveDeck
          deck={action.deck}
          decks={decks}
          onDone={done}
          onClose={close}
        />
      )}
      {action?.kind === "delete" && (
        <DeleteDeck
          deck={action.deck}
          decks={decks}
          onDone={() => {
            done();
            setDeletions((count) => count + 1);
          }}
          onClose={close}
        />
      )}
    </main>
  );
}
