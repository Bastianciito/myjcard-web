"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { UntilStarted } from "@/components/until-started";
import { useDeckChange } from "@/components/use-deck-change";
import { allPresets, type Deck, type Preset } from "@/lib/api/lists";
import { failureText } from "@/lib/failures";
import { PRESETS_PATH } from "@/lib/paths";
import { messages } from "@/messages/es";

export function DeckPreset({
  deck,
  decks,
  presets,
}: {
  deck: Deck;
  decks: Deck[];
  presets: Preset[];
}) {
  const router = useRouter();
  const [chosen, setChosen] = useState<string>();
  const [isSaved, setIsSaved] = useState(false);

  async function changedNames(before: Deck, after: Deck) {
    const listed = await allPresets();
    const names = new Map(
      (listed.ok ? listed.data : presets).map(({ id, name }) => [id, name]),
    );
    const old = names.get(before.preset_id);
    const now = names.get(after.preset_id);
    return old === undefined || now === undefined
      ? messages.decks.changedPreset
      : messages.decks.changedPresetNames(old, now);
  }

  const { base, changes, failure, isSending, change } = useDeckChange(
    deck,
    decks,
    () => {
      setChosen(undefined);
      setIsSaved(true);
      router.refresh();
    },
    changedNames,
  );
  const isOffered = presets.some(({ id }) => id === chosen);
  const value = chosen !== undefined && isOffered ? chosen : base.preset_id;
  const current = presets.find(({ id }) => id === base.preset_id);

  function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isSending && value !== base.preset_id) {
      setIsSaved(false);
      void change({ preset_id: value });
    }
  }

  return (
    <section className="flex w-full flex-col items-start gap-3">
      <h2 className="text-lg font-medium">{messages.deck.preset}</h2>
      {current && (
        <Link
          href={PRESETS_PATH}
          className="break-all underline underline-offset-4"
        >
          {current.name}
        </Link>
      )}
      <form onSubmit={save} className="flex w-full max-w-sm flex-col gap-2">
        <UntilStarted>
          <label htmlFor="deck-preset" className="text-sm font-medium">
            {messages.deck.changePreset}
          </label>
          <Select
            id="deck-preset"
            value={value}
            onChange={(event) => {
              setIsSaved(false);
              setChosen(event.target.value);
            }}
          >
            {presets.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
          <div
            role="status"
            className="flex flex-col gap-1 text-sm font-medium empty:-mt-2"
          >
            {isSaved && <p>{messages.deck.presetSaved}</p>}
            {changes && (
              <>
                <p>{messages.decks.changedElsewhere}</p>
                {changes.map((line) => (
                  <p key={line}>{line}</p>
                ))}
                <p>{messages.decks.repeat}</p>
              </>
            )}
          </div>
          <p role="alert" className="text-sm text-destructive empty:-mt-2">
            {failure && failureText(failure)}
          </p>
          <Button
            type="submit"
            variant="outline"
            className="self-start"
            aria-disabled={isSending}
          >
            {isSending ? messages.common.saving : messages.deck.savePreset}
          </Button>
        </UntilStarted>
      </form>
    </section>
  );
}
