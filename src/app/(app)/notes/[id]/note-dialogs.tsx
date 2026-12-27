"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";
import type { Deck } from "@/lib/api/lists";
import { attempt, type Failure } from "@/lib/api/outcome";
import type { components } from "@/lib/api/schema";
import { failureText } from "@/lib/failures";
import { cardName, deckName, type Card } from "@/lib/notes/cards";
import { messages } from "@/messages/es";

const { note: texts } = messages;

export function EmptiedCards({
  cards,
  noteType,
  decks,
  onConfirm,
  onClose,
}: {
  cards: Card[];
  noteType: components["schemas"]["NoteTypeDetail"];
  decks: Deck[];
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog title={texts.emptiedTitle} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p>{texts.emptiedLead(cards.length)}</p>
        <ul className="max-h-40 list-disc overflow-y-auto pl-6 break-words">
          {cards.map((card) => (
            <li key={card.id}>
              {cardName(card, noteType)} ({deckName(decks, card.deck_id)})
            </li>
          ))}
        </ul>
        <p className="font-medium">{texts.emptiedHistory}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {messages.common.cancel}
          </Button>
          <Button onClick={onConfirm}>{texts.emptiedConfirm}</Button>
        </div>
      </div>
    </Dialog>
  );
}

export function DeleteNote({
  noteId,
  cards,
  onGone,
  onClose,
}: {
  noteId: string;
  cards: number;
  onGone: () => void;
  onClose: () => void;
}) {
  const [failure, setFailure] = useState<Failure>();
  const [isSending, setIsSending] = useState(false);

  async function remove() {
    if (isSending) {
      return;
    }
    setIsSending(true);
    setFailure(undefined);
    const outcome = await attempt(() =>
      apiClient().DELETE("/api/v1/notes/{note_id}", {
        params: { path: { note_id: noteId } },
      }),
    );
    if (outcome.ok || outcome.failure.status === 404) {
      onGone();
      return;
    }
    setFailure(outcome.failure);
    setIsSending(false);
  }

  return (
    <Dialog title={texts.deleteTitle} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p>{texts.deleteWarning(cards)}</p>
        <p role="alert" className="text-sm text-destructive empty:-mt-4">
          {failure && failureText(failure)}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {messages.common.cancel}
          </Button>
          <Button aria-disabled={isSending} onClick={remove}>
            {isSending ? messages.common.deleting : messages.common.delete}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
