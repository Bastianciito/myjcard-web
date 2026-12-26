import { useRouter } from "next/navigation";
import { useState } from "react";

import { apiClient } from "@/lib/api/client";
import { allDecks, type Deck } from "@/lib/api/lists";
import { attempt, type Failure } from "@/lib/api/outcome";
import type { components } from "@/lib/api/schema";
import { fullName } from "@/lib/decks/tree";
import { messages } from "@/messages/es";

type PresetNames = (before: Deck, after: Deck) => Promise<string>;

const unnamedPreset: PresetNames = async () => messages.decks.changedPreset;

type DeckChange = components["schemas"]["DeckUpdate"];
type Gone = { id: string; name: string };

function parentName({ parent_id }: Deck, decks: Deck[]): string {
  if (parent_id === null) {
    return messages.decks.firstLevel;
  }
  return decks.some(({ id }) => id === parent_id)
    ? fullName(decks, parent_id)
    : messages.decks.otherDeck;
}

async function differences(
  before: Deck,
  after: Deck,
  decks: Deck[],
): Promise<string[]> {
  const lines: string[] = [];
  if (before.name !== after.name) {
    lines.push(messages.decks.changedName(before.name, after.name));
  }
  if (before.parent_id !== after.parent_id) {
    const listed = await allDecks();
    lines.push(
      messages.decks.changedParent(
        parentName(before, decks),
        parentName(after, listed.ok ? listed.data : decks),
      ),
    );
  }
  return lines;
}

export function useDeckChange(
  deck: Deck,
  decks: Deck[],
  onDone: (saved: Deck) => void,
  describePreset: PresetNames = unnamedPreset,
) {
  const router = useRouter();
  const [base, setBase] = useState(deck);
  const [changes, setChanges] = useState<string[]>();
  const [failure, setFailure] = useState<Failure>();
  const [goneParent, setGoneParent] = useState<Gone>();
  const [isSending, setIsSending] = useState(false);
  const path = { deck_id: deck.id };

  function readDeck() {
    return attempt(() =>
      apiClient().GET("/api/v1/decks/{deck_id}", { params: { path } }),
    );
  }

  function fail(failed: Failure) {
    setFailure(failed);
    if (failed.status === 404) {
      router.refresh();
    }
  }

  async function findGoneParent(failed: Failure, parent?: string | null) {
    if (failed.code === "deck_not_found" && parent) {
      if ((await readDeck()).ok) {
        setGoneParent({ id: parent, name: fullName(decks, parent) });
      }
    }
  }

  async function readAgain() {
    const fresh = await readDeck();
    if (!fresh.ok) {
      fail(fresh.failure);
      return;
    }
    const lines = await differences(base, fresh.data, decks);
    if (base.preset_id !== fresh.data.preset_id) {
      lines.push(await describePreset(base, fresh.data));
    }
    setChanges(lines);
    setBase(fresh.data);
    router.refresh();
  }

  async function change(body: DeckChange) {
    setIsSending(true);
    setFailure(undefined);
    setGoneParent(undefined);
    const outcome = await attempt(() =>
      apiClient().PATCH("/api/v1/decks/{deck_id}", {
        params: { path, header: { "If-Match": `"${base.version}"` } },
        body,
      }),
    );
    if (outcome.ok) {
      setBase(outcome.data);
      setChanges(undefined);
      setIsSending(false);
      onDone(outcome.data);
      return;
    }
    if (outcome.failure.status === 412) {
      await readAgain();
    } else {
      await findGoneParent(outcome.failure, body.parent_id);
      fail(outcome.failure);
    }
    setIsSending(false);
  }

  return { base, changes, failure, goneParent, isSending, change };
}
