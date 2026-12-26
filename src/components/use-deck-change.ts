import { useRouter } from "next/navigation";
import { useState } from "react";

import { apiClient } from "@/lib/api/client";
import type { Deck } from "@/lib/api/lists";
import { attempt, type Failure } from "@/lib/api/outcome";
import type { components } from "@/lib/api/schema";
import { fullName } from "@/lib/decks/tree";
import { messages } from "@/messages/es";

type PresetNames = (before: Deck, after: Deck) => Promise<string>;

const unnamedPreset: PresetNames = async () => messages.decks.changedPreset;

function differences(before: Deck, after: Deck, decks: Deck[]): string[] {
  const inside = ({ parent_id }: Deck) =>
    parent_id === null ? messages.decks.firstLevel : fullName(decks, parent_id);
  return [
    before.name !== after.name &&
      messages.decks.changedName(before.name, after.name),
    before.parent_id !== after.parent_id &&
      messages.decks.changedParent(inside(before), inside(after)),
  ].filter((line) => line !== false);
}

export function useDeckChange(
  deck: Deck,
  decks: Deck[],
  onDone: () => void,
  describePreset: PresetNames = unnamedPreset,
) {
  const router = useRouter();
  const [base, setBase] = useState(deck);
  const [changes, setChanges] = useState<string[]>();
  const [failure, setFailure] = useState<Failure>();
  const [isSending, setIsSending] = useState(false);
  const path = { deck_id: deck.id };

  function fail(failed: Failure) {
    setFailure(failed);
    if (failed.status === 404) {
      router.refresh();
    }
  }

  async function readAgain() {
    const fresh = await attempt(() =>
      apiClient().GET("/api/v1/decks/{deck_id}", { params: { path } }),
    );
    if (!fresh.ok) {
      fail(fresh.failure);
      return;
    }
    const lines = differences(base, fresh.data, decks);
    if (base.preset_id !== fresh.data.preset_id) {
      lines.push(await describePreset(base, fresh.data));
    }
    setChanges(lines);
    setBase(fresh.data);
    router.refresh();
  }

  async function change(body: components["schemas"]["DeckUpdate"]) {
    setIsSending(true);
    setFailure(undefined);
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
      onDone();
      return;
    }
    if (outcome.failure.status === 412) {
      await readAgain();
    } else {
      fail(outcome.failure);
    }
    setIsSending(false);
  }

  return { base, changes, failure, isSending, change };
}
