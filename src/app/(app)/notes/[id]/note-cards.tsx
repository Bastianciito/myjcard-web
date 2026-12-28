"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { apiClient } from "@/lib/api/client";
import { allDecks, type Deck } from "@/lib/api/lists";
import { attempt, type Failure } from "@/lib/api/outcome";
import type { components } from "@/lib/api/schema";
import { failureText } from "@/lib/failures";
import {
  cardChanges,
  cardName,
  deckName,
  dueDate,
  isBuried,
  newest,
  type Card,
} from "@/lib/notes/cards";
import { messages } from "@/messages/es";

type CardUpdate = components["schemas"]["CardUpdate"];
type NoteType = components["schemas"]["NoteTypeDetail"];

type Message = { cardId: string; problem?: string; changes?: string[] };
type Asked = { kind: "move" | "reset"; card: Card };

const { cards: texts } = messages.note;

function Facts({
  card,
  decks,
  today,
  timezone,
}: {
  card: Card;
  decks: Deck[];
  today: string;
  timezone: string;
}) {
  const facts: [string, string][] = [
    [texts.deck, deckName(decks, card.deck_id)],
    [texts.state, texts.states[card.state]],
    ...(card.due === null
      ? []
      : [[texts.due, dueDate(card.due, timezone)] as [string, string]]),
    [texts.interval, texts.days(card.interval_days)],
    [texts.reps, String(card.reps)],
    [texts.lapses, String(card.lapses)],
  ];
  return (
    <>
      <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="flex min-w-0 gap-1.5">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 font-medium wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      {card.suspended && (
        <p className="text-sm font-semibold">{texts.suspended}</p>
      )}
      {isBuried(card, today) && (
        <p className="text-sm font-semibold">{texts.buried}</p>
      )}
    </>
  );
}

function MoveCard({
  card,
  name,
  decks,
  onMove,
  onClose,
}: {
  card: Card;
  name: string;
  decks: Deck[];
  onMove: (deckId: string) => void;
  onClose: () => void;
}) {
  const options = decks
    .filter(({ id }) => id !== card.deck_id)
    .map(({ id }) => ({ id, label: deckName(decks, id) }))
    .toSorted((one, other) => one.label.localeCompare(other.label, "es"));
  const [chosen, setChosen] = useState(options[0]?.id ?? "");
  return (
    <Dialog title={texts.moveTitle(name)} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (chosen !== "") {
            onMove(chosen);
          }
        }}
      >
        <div className="flex flex-col gap-2">
          <label htmlFor="card-deck" className="text-sm font-medium">
            {texts.destination}
          </label>
          <Select
            id="card-deck"
            value={chosen}
            onChange={(event) => setChosen(event.target.value)}
          >
            {options.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {messages.common.cancel}
          </Button>
          <Button type="submit">{texts.move}</Button>
        </div>
      </form>
    </Dialog>
  );
}

function ResetCard({
  name,
  onReset,
  onClose,
}: {
  name: string;
  onReset: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog title={texts.resetTitle(name)} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p>{texts.resetWarning}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {messages.common.cancel}
          </Button>
          <Button onClick={onReset}>{texts.reset}</Button>
        </div>
      </div>
    </Dialog>
  );
}

export function NoteCards({
  noteId,
  noteType,
  cards,
  onCards,
  decks: listed,
  today,
  timezone,
}: {
  noteId: string;
  noteType: NoteType;
  cards: Card[];
  onCards: (change: (cards: Card[]) => Card[]) => void;
  decks: Deck[];
  today: string;
  timezone: string;
}) {
  const [decks, setDecks] = useState(listed);
  const [asked, setAsked] = useState<Asked>();
  const [message, setMessage] = useState<Message>();
  const [isGone, setIsGone] = useState(false);
  const sending = useRef(new Set<string>());

  async function readCards(card: Card, failure: Failure) {
    const fresh = await attempt(() =>
      apiClient().GET("/api/v1/notes/{note_id}", {
        params: { path: { note_id: noteId } },
      }),
    );
    if (!fresh.ok) {
      setMessage({ cardId: card.id, problem: failureText(fresh.failure) });
      return;
    }
    onCards((shown) => newest(shown, fresh.data.cards));
    const now = fresh.data.cards.find(({ id }) => id === card.id);
    if (now === undefined) {
      setIsGone(true);
    } else if (failure.status === 412) {
      setMessage({
        cardId: card.id,
        changes: cardChanges(card, now, decks, today),
      });
    }
  }

  async function explain(card: Card, failure: Failure) {
    if (failure.status === 412 || failure.code === "card_not_found") {
      await readCards(card, failure);
      return;
    }
    if (failure.code === "deck_not_found") {
      const fresh = await allDecks();
      if (fresh.ok) {
        setDecks(fresh.data);
      }
    }
    setMessage({ cardId: card.id, problem: failureText(failure) });
  }

  function clearMessage(cardId: string) {
    setMessage((current) => (current?.cardId === cardId ? undefined : current));
  }

  async function change(card: Card, body: CardUpdate) {
    setAsked(undefined);
    if (sending.current.has(card.id)) {
      setMessage({ cardId: card.id, problem: texts.busy });
      return;
    }
    sending.current.add(card.id);
    clearMessage(card.id);
    setIsGone(false);
    const outcome = await attempt(() =>
      apiClient().PATCH("/api/v1/cards/{card_id}", {
        params: {
          path: { card_id: card.id },
          header: { "If-Match": `"${card.version}"` },
        },
        body,
      }),
    );
    if (outcome.ok) {
      onCards((current) =>
        current.map((one) => (one.id === card.id ? outcome.data : one)),
      );
      setAsked((open) =>
        open?.card.id === card.id ? { ...open, card: outcome.data } : open,
      );
      clearMessage(card.id);
    } else {
      await explain(card, outcome.failure);
    }
    sending.current.delete(card.id);
  }

  return (
    <section className="flex w-full flex-col gap-3">
      <h2 className="text-lg font-medium">{texts.heading}</h2>
      <p role="alert" className="text-sm text-destructive empty:-mt-3">
        {isGone && texts.gone}
      </p>
      <ul className="flex flex-col gap-3">
        {cards.map((card) => {
          const name = cardName(card, noteType);
          const own = message?.cardId === card.id ? message : undefined;
          const isHidden = isBuried(card, today);
          const named = (label: string) => texts.actionOf(label, name);
          const suspending = card.suspended ? texts.unsuspend : texts.suspend;
          const burying = isHidden ? texts.unbury : texts.bury;
          return (
            <li key={card.id}>
              <div
                role="group"
                aria-label={name}
                className="flex flex-col gap-2 rounded-md border p-3"
              >
                <h3 className="font-medium break-words">{name}</h3>
                <Facts
                  card={card}
                  decks={decks}
                  today={today}
                  timezone={timezone}
                />
                <div
                  role="status"
                  className="flex flex-col gap-1 text-sm font-medium empty:-mt-2"
                >
                  {own?.changes && (
                    <>
                      <p>{texts.changedElsewhere}</p>
                      {own.changes.map((line) => (
                        <p key={line}>{line}</p>
                      ))}
                    </>
                  )}
                </div>
                <p
                  role="alert"
                  className="text-sm text-destructive empty:-mt-2"
                >
                  {own?.problem}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={named(suspending)}
                    onClick={() =>
                      void change(card, { suspended: !card.suspended })
                    }
                  >
                    {suspending}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={named(burying)}
                    onClick={() => void change(card, { buried: !isHidden })}
                  >
                    {burying}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={named(texts.move)}
                    onClick={() => setAsked({ kind: "move", card })}
                  >
                    {texts.move}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={named(texts.reset)}
                    onClick={() => setAsked({ kind: "reset", card })}
                  >
                    {texts.reset}
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {asked?.kind === "move" && (
        <MoveCard
          card={asked.card}
          name={cardName(asked.card, noteType)}
          decks={decks}
          onMove={(deck_id) => void change(asked.card, { deck_id })}
          onClose={() => setAsked(undefined)}
        />
      )}
      {asked?.kind === "reset" && (
        <ResetCard
          name={cardName(asked.card, noteType)}
          onReset={() => void change(asked.card, { reset: true })}
          onClose={() => setAsked(undefined)}
        />
      )}
    </section>
  );
}
