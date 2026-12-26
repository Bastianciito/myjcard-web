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

type Opened = DeckAction & { opening: number };

export function DeckManager({
  decks,
  stats,
}: {
  decks: Deck[];
  stats: DeckStatsItem[];
}) {
  const router = useRouter();
  const [action, setAction] = useState<Opened>();
  const openings = useRef(0);
  const [deletions, setDeletions] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (deletions > 0 && !document.querySelector("dialog[open]")) {
      heading.current?.focus();
    }
  }, [deletions]);

  function open(next: DeckAction) {
    openings.current += 1;
    setAction({ ...next, opening: openings.current });
  }

  function close(opened: Opened) {
    setAction((current) => (current === opened ? undefined : current));
  }

  function closing(opened: Opened) {
    return {
      onClose: () => close(opened),
      onDone: () => {
        router.refresh();
        close(opened);
      },
    };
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
        <Button onClick={() => open({ kind: "create" })}>
          {messages.decks.create}
        </Button>
      </div>
      {decks.length === 0 ? (
        <p className="text-muted-foreground">{messages.decks.empty}</p>
      ) : (
        <DeckBranch
          nodes={deckTree(decks)}
          counts={new Map(stats.map((item) => [item.deck_id, item]))}
          onAction={open}
        />
      )}
      {action?.kind === "create" && (
        <NewDeck
          key={action.opening}
          parent={action.deck}
          {...closing(action)}
        />
      )}
      {action?.kind === "rename" && (
        <RenameDeck
          key={action.opening}
          deck={action.deck}
          decks={decks}
          {...closing(action)}
        />
      )}
      {action?.kind === "move" && (
        <MoveDeck
          key={action.opening}
          deck={action.deck}
          decks={decks}
          {...closing(action)}
        />
      )}
      {action?.kind === "delete" && (
        <DeleteDeck
          key={action.opening}
          deck={action.deck}
          decks={decks}
          onClose={() => close(action)}
          onDone={() => {
            closing(action).onDone();
            setDeletions((count) => count + 1);
          }}
        />
      )}
    </main>
  );
}
