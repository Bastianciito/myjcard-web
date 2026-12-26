"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useDeckChange } from "@/components/use-deck-change";
import { apiClient } from "@/lib/api/client";
import type { Deck } from "@/lib/api/lists";
import { attempt, type Failure } from "@/lib/api/outcome";
import { fullName, subdecks } from "@/lib/decks/tree";
import { failureText } from "@/lib/failures";
import { messages } from "@/messages/es";

type Closing = { onDone: (saved?: Deck) => void; onClose: () => void };
type Editing = Closing & { deck: Deck; decks: Deck[] };

function deckFailureText(failure: Failure, subject?: string): string {
  return failure.code === "deck_not_found" && subject !== undefined
    ? messages.decks.gone(subject)
    : failureText(failure);
}

function isNameFailure({ code, errors }: Failure): boolean {
  return (
    code === "deck_name_taken" || errors.some(({ loc }) => loc[1] === "name")
  );
}

function DeckForm({
  submit,
  sending,
  isSending,
  failure,
  changes,
  subject,
  onSubmit,
  onClose,
  children,
}: {
  submit: string;
  sending: string;
  isSending: boolean;
  failure?: Failure;
  changes?: string[];
  subject?: string;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isSending) {
      onSubmit();
    }
  }

  return (
    <form noValidate onSubmit={send} className="flex flex-col gap-4">
      <div
        role="status"
        className="flex flex-col gap-1 text-sm font-medium empty:-mb-4"
      >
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
      {children}
      <p role="alert" className="text-sm text-destructive empty:-mt-4">
        {failure &&
          !isNameFailure(failure) &&
          deckFailureText(failure, subject)}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          {messages.common.cancel}
        </Button>
        <Button type="submit" aria-disabled={isSending}>
          {isSending ? sending : submit}
        </Button>
      </div>
    </form>
  );
}

function NameField({
  value,
  failure,
  onChange,
}: {
  value: string;
  failure?: Failure;
  onChange: (value: string) => void;
}) {
  const isWrong = failure !== undefined && isNameFailure(failure);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="deck-name" className="text-sm font-medium">
        {messages.decks.name}
      </label>
      <Input
        id="deck-name"
        name="name"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={isWrong}
        aria-describedby={
          isWrong ? "deck-name-help deck-name-error" : "deck-name-help"
        }
      />
      <p id="deck-name-help" className="text-sm text-muted-foreground">
        {messages.decks.nameHelp}
      </p>
      {isWrong && (
        <p
          id="deck-name-error"
          role="alert"
          className="text-sm text-destructive"
        >
          {failure.code === "deck_name_taken"
            ? failureText(failure)
            : messages.decks.invalidName}
        </p>
      )}
    </div>
  );
}

export function NewDeck({
  parent,
  onDone,
  onClose,
}: Closing & { parent?: Deck }) {
  const [name, setName] = useState("");
  const [failure, setFailure] = useState<Failure>();
  const [isSending, setIsSending] = useState(false);

  async function create() {
    setIsSending(true);
    setFailure(undefined);
    const outcome = await attempt(() =>
      apiClient().POST("/api/v1/decks", {
        body: { name, ...(parent && { parent_id: parent.id }) },
      }),
    );
    if (outcome.ok) {
      onDone();
      return;
    }
    setFailure(outcome.failure);
    setIsSending(false);
  }

  return (
    <Dialog
      title={
        parent
          ? messages.decks.createInTitle(parent.name)
          : messages.decks.createTitle
      }
      onClose={onClose}
    >
      <DeckForm
        submit={messages.decks.createSubmit}
        sending={messages.decks.creating}
        isSending={isSending}
        failure={failure}
        subject={parent?.name}
        onSubmit={create}
        onClose={onClose}
      >
        <NameField value={name} failure={failure} onChange={setName} />
      </DeckForm>
    </Dialog>
  );
}

export function RenameDeck({ deck, decks, onDone, onClose }: Editing) {
  const { base, change, goneParent, ...state } = useDeckChange(
    deck,
    decks,
    onDone,
  );
  const [name, setName] = useState(deck.name);

  return (
    <Dialog title={messages.decks.renameTitle(deck.name)} onClose={onClose}>
      <DeckForm
        submit={messages.common.save}
        sending={messages.common.saving}
        subject={goneParent?.name ?? deck.name}
        onSubmit={() => (name === base.name ? onClose() : change({ name }))}
        onClose={onClose}
        {...state}
      >
        <NameField value={name} failure={state.failure} onChange={setName} />
      </DeckForm>
    </Dialog>
  );
}

export function MoveDeck({ deck, decks, onDone, onClose }: Editing) {
  const { base, change, goneParent, ...state } = useDeckChange(
    deck,
    decks,
    onDone,
  );
  const [chosen, setChosen] = useState<string>();
  const below = new Set(
    [deck, ...subdecks(decks, deck.id)].map(({ id }) => id),
  );
  const destinations = decks
    .filter(({ id }) => !below.has(id) && id !== goneParent?.id)
    .map(({ id }) => ({ id, label: fullName(decks, id) }))
    .toSorted((one, other) => one.label.localeCompare(other.label, "es"));
  const isOffered =
    chosen === "" || destinations.some(({ id }) => id === chosen);
  const value =
    chosen !== undefined && isOffered ? chosen : (base.parent_id ?? "");

  function move() {
    const parent_id = value === "" ? null : value;
    if (parent_id === base.parent_id) {
      onClose();
    } else {
      void change({ parent_id });
    }
  }

  return (
    <Dialog title={messages.decks.moveTitle(deck.name)} onClose={onClose}>
      <DeckForm
        submit={messages.decks.move}
        sending={messages.decks.moving}
        subject={goneParent?.name ?? deck.name}
        onSubmit={move}
        onClose={onClose}
        {...state}
      >
        <div className="flex flex-col gap-2">
          <label htmlFor="deck-parent" className="text-sm font-medium">
            {messages.decks.destination}
          </label>
          <Select
            id="deck-parent"
            value={value}
            onChange={(event) => setChosen(event.target.value)}
            aria-describedby="deck-parent-help"
          >
            <option value="">{messages.decks.firstLevel}</option>
            {destinations.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
          <p id="deck-parent-help" className="text-sm text-muted-foreground">
            {messages.decks.destinationHelp}
          </p>
        </div>
      </DeckForm>
    </Dialog>
  );
}

export function DeleteDeck({ deck, decks, onDone, onClose }: Editing) {
  const router = useRouter();
  const [failure, setFailure] = useState<Failure>();
  const [isSending, setIsSending] = useState(false);
  const lost = subdecks(decks, deck.id);

  async function remove() {
    setIsSending(true);
    setFailure(undefined);
    const outcome = await attempt(() =>
      apiClient().DELETE("/api/v1/decks/{deck_id}", {
        params: { path: { deck_id: deck.id } },
      }),
    );
    if (outcome.ok) {
      onDone();
      return;
    }
    setFailure(outcome.failure);
    setIsSending(false);
    if (outcome.failure.status === 404) {
      router.refresh();
    }
  }

  return (
    <Dialog title={messages.decks.deleteTitle(deck.name)} onClose={onClose}>
      <DeckForm
        submit={messages.common.delete}
        sending={messages.common.deleting}
        isSending={isSending}
        failure={failure}
        subject={deck.name}
        onSubmit={remove}
        onClose={onClose}
      >
        <p>{messages.decks.deleteOne(deck.name)}</p>
        {lost.length === 0 ? (
          <p>{messages.decks.deleteNoSubdecks}</p>
        ) : (
          <div>
            <p>{messages.decks.deleteSubdecks(lost.length)}</p>
            <ul className="max-h-40 list-disc overflow-y-auto pl-6 break-words">
              {lost.map(({ id }) => (
                <li key={id}>{fullName(decks, id)}</li>
              ))}
            </ul>
          </div>
        )}
        <p>{messages.decks.deleteCards}</p>
      </DeckForm>
    </Dialog>
  );
}
