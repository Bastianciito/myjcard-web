"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { UntilStarted } from "@/components/until-started";
import { useReturnFocus } from "@/components/use-return-focus";
import type { Deck } from "@/lib/api/lists";
import type { components } from "@/lib/api/schema";
import { deckTree, subdecks } from "@/lib/decks/tree";
import { messages } from "@/messages/es";

import { DeleteDeck, MoveDeck, NewDeck, RenameDeck } from "./deck-dialogs";
import { DeckBranch, deckLinkId, type DeckAction } from "./deck-tree";

type DeckStatsItem = components["schemas"]["DeckStatsItem"];

type Opened = DeckAction & { opening: number };

function upToDate(
  listed: Deck[],
  saved: ReadonlyMap<string, Deck>,
  removed: ReadonlySet<string>,
): Deck[] {
  const current = listed.map((deck) => {
    const newer = saved.get(deck.id);
    return newer && newer.version > deck.version ? newer : deck;
  });
  const hidden = new Set(
    [...removed].flatMap((id) => [
      id,
      ...subdecks(current, id).map((below) => below.id),
    ]),
  );
  return current.filter(({ id }) => !hidden.has(id));
}

export function DeckManager({
  decks: listed,
  stats,
}: {
  decks: Deck[];
  stats: DeckStatsItem[];
}) {
  const router = useRouter();
  const [action, setAction] = useState<Opened>();
  const [saved, setSaved] = useState<ReadonlyMap<string, Deck>>(new Map());
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const openings = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const stillListed = [...removed].filter((id) =>
    listed.some((deck) => deck.id === id),
  );
  if (stillListed.length < removed.size) {
    setRemoved(new Set(stillListed));
  }
  const decks = upToDate(listed, saved, removed);
  const remember = useReturnFocus(action !== undefined, heading, listed);

  function open(next: DeckAction, element: HTMLElement) {
    openings.current += 1;
    remember({
      element,
      substituteId: next.deck && deckLinkId(next.deck.id),
    });
    setAction({ ...next, opening: openings.current });
  }

  function close(opened: Opened) {
    setAction((current) => (current === opened ? undefined : current));
  }

  function closing(opened: Opened) {
    return {
      onClose: () => close(opened),
      onDone: (changed?: Deck) => {
        if (changed) {
          setSaved((current) => new Map(current).set(changed.id, changed));
        }
        router.refresh();
        close(opened);
      },
    };
  }

  function forget({ id }: Deck) {
    setRemoved((current) => new Set(current).add(id));
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6">
      <UntilStarted>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1
            ref={heading}
            tabIndex={-1}
            className="text-3xl font-semibold tracking-tight"
          >
            {messages.decks.heading}
          </h1>
          <Button
            onClick={(event) => open({ kind: "create" }, event.currentTarget)}
          >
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
      </UntilStarted>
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
            forget(action.deck);
            closing(action).onDone();
          }}
        />
      )}
    </main>
  );
}
