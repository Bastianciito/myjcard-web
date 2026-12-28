"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type SubmitEvent } from "react";

import { FormatHelp } from "@/components/format-help";
import { NoteFields } from "@/components/note-fields";
import { Button } from "@/components/ui/button";
import { UntilStarted } from "@/components/until-started";
import { useErrorFocus } from "@/components/use-error-focus";
import { useStudyDay } from "@/components/use-study-day";
import { useUnsavedGuard } from "@/components/use-unsaved-guard";
import { apiClient } from "@/lib/api/client";
import type { Deck } from "@/lib/api/lists";
import { attempt, type Failure } from "@/lib/api/outcome";
import type { components } from "@/lib/api/schema";
import { newest, type Card } from "@/lib/notes/cards";
import {
  draftOf,
  isEdited,
  merge,
  savedOf,
  updateOf,
  type Change,
  type Draft,
  type Removed,
} from "@/lib/notes/draft";
import { NO_ERRORS, noteErrors, type NoteErrors } from "@/lib/notes/errors";
import { NOTES_PATH } from "@/lib/paths";
import { releaseUnsaved } from "@/lib/unsaved";
import { messages } from "@/messages/es";

import { DeleteNote, EmptiedCards } from "./note-dialogs";
import { NoteCards } from "./note-cards";

type Note = components["schemas"]["NoteDetail"];
type NoteType = components["schemas"]["NoteTypeDetail"];
type Update = components["schemas"]["NoteUpdate"];

type Emptied = { update: Update; sent: Draft; ids: string[] };
type Conflict = { changes: Change[] };

const { note: texts } = messages;

function ConflictNotice({ changes }: Conflict) {
  return (
    <>
      <p>{texts.changedElsewhere}</p>
      {changes.length === 0 && <p>{texts.changedNothingVisible}</p>}
      {changes.map(({ field, value, isKept }) => (
        <div key={field ?? ""} className="flex flex-col gap-1">
          <p>{texts.changedValue(field ?? texts.tags)}</p>
          <p
            dir="auto"
            className="max-h-40 overflow-y-auto border-l pl-3 font-normal break-words whitespace-pre-wrap"
          >
            {value === "" ? texts.emptyValue : value}
          </p>
          {isKept && <p>{texts.keptMine}</p>}
        </div>
      ))}
      <p>{texts.repeat}</p>
    </>
  );
}

export function NoteScreen({
  note,
  noteType,
  decks,
  today,
  timezone,
  dayStartHour,
}: {
  note: Note;
  noteType: NoteType;
  decks: Deck[];
  today: string;
  timezone: string;
  dayStartHour: number;
}) {
  const router = useRouter();
  const [type, setType] = useState(noteType);
  const [base, setBase] = useState(() => savedOf(note));
  const [draft, setDraft] = useState(() => draftOf(savedOf(note)));
  const latest = useRef(draft);
  const [cards, setCards] = useState<Card[]>(note.cards);
  const [errors, setErrors] = useState<NoteErrors>(NO_ERRORS);
  const [notice, setNotice] = useState<string>();
  const [conflict, setConflict] = useState<Conflict>();
  const [removed, setRemoved] = useState<Removed[]>([]);
  const [emptied, setEmptied] = useState<Emptied>();
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const path = { note_id: note.id };
  const names = type.fields.map(({ name }) => name);
  const day = useStudyDay(today, timezone, dayStartHour);

  useUnsavedGuard(isEdited(names, base, draft) || removed.length > 0);
  useErrorFocus(errors);

  function takeCards(answered: Card[]) {
    setCards((shown) => newest(shown, answered));
  }

  function show(next: Draft) {
    latest.current = next;
    setDraft(next);
  }

  function fail(failure: Failure, update: Update = {}) {
    if (failure.code === "note_not_found") {
      setErrors({ fields: new Map(), general: texts.gone });
      return;
    }
    setErrors(noteErrors(failure, names[0], update.tags ?? []));
  }

  async function readAgain() {
    const [fresh, freshType] = await Promise.all([
      attempt(() =>
        apiClient().GET("/api/v1/notes/{note_id}", { params: { path } }),
      ),
      attempt(() =>
        apiClient().GET("/api/v1/note-types/{note_type_id}", {
          params: { path: { note_type_id: type.id } },
        }),
      ),
    ]);
    if (!fresh.ok) {
      fail(fresh.failure);
      return undefined;
    }
    if (!freshType.ok) {
      fail(freshType.failure);
      return undefined;
    }
    const saved = savedOf(fresh.data);
    const merged = merge(
      freshType.data.fields.map(({ name }) => name),
      base,
      saved,
      latest.current,
    );
    show(merged.draft);
    setRemoved((current) => [...current, ...merged.removed]);
    setType(freshType.data);
    setBase(saved);
    takeCards(fresh.data.cards);
    return { cards: fresh.data.cards, changes: merged.changes };
  }

  async function askToDelete(update: Update, sent: Draft, failure: Failure) {
    const ids = failure.errors.map(({ loc }) => String(loc[1]));
    const namesAll = (known: Card[]) =>
      ids.every((id) => known.some((card) => card.id === id));
    if (!namesAll(cards)) {
      const fresh = await attempt(() =>
        apiClient().GET("/api/v1/notes/{note_id}", { params: { path } }),
      );
      if (!fresh.ok) {
        fail(fresh.failure);
        return;
      }
      takeCards(fresh.data.cards);
      if (!namesAll(fresh.data.cards)) {
        fail(failure, update);
        return;
      }
    }
    setEmptied({ update, sent, ids });
  }

  async function send(update: Update, sent: Draft) {
    setIsSending(true);
    setErrors(NO_ERRORS);
    setNotice(undefined);
    const outcome = await attempt(() =>
      apiClient().PATCH("/api/v1/notes/{note_id}", {
        params: { path, header: { "If-Match": `"${base.version}"` } },
        body: update,
      }),
    );
    if (outcome.ok) {
      const saved = savedOf(outcome.data);
      const current = latest.current;
      const isUntouched = current === sent;
      show(
        current.tags === sent.tags
          ? { ...current, tags: draftOf(saved).tags }
          : current,
      );
      setBase(saved);
      takeCards(outcome.data.cards);
      setConflict(undefined);
      setNotice(texts.saved);
      if (isUntouched) {
        router.refresh();
      }
    } else if (outcome.failure.status === 412) {
      const read = await readAgain();
      if (read) {
        setConflict({ changes: read.changes });
      }
    } else if (
      outcome.failure.code === "edit_empties_card" &&
      !update.delete_cards
    ) {
      await askToDelete(update, sent, outcome.failure);
    } else {
      if (outcome.failure.code === "note_fields_mismatch") {
        await readAgain();
      }
      fail(outcome.failure, update);
    }
    setIsSending(false);
  }

  function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSending) {
      return;
    }
    const update = updateOf(names, base, latest.current);
    if (update === undefined) {
      setErrors(NO_ERRORS);
      setNotice(texts.unchanged);
      return;
    }
    void send(update, latest.current);
  }

  function leave() {
    releaseUnsaved();
    router.replace(NOTES_PATH);
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col items-start gap-6 px-4 py-6">
      <Link href={NOTES_PATH} className="text-sm underline underline-offset-4">
        {texts.back}
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">
          {texts.editHeading}
        </h1>
        <p className="text-sm break-words text-muted-foreground">
          {texts.typeOf(type.name)}
        </p>
      </div>
      <form noValidate onSubmit={save} className="flex w-full flex-col gap-5">
        <UntilStarted>
          <div
            role="status"
            className="flex flex-col gap-2 text-sm font-medium empty:-mb-5"
          >
            {conflict && <ConflictNotice {...conflict} />}
            {removed.map(({ field, text }) => (
              <div key={field} className="flex flex-col gap-1">
                <p>{texts.removedField(field)}</p>
                <p className="border-l pl-3 font-normal break-words whitespace-pre-wrap">
                  {text}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="self-start"
                  aria-label={texts.discardOf(field)}
                  onClick={() =>
                    setRemoved((current) =>
                      current.filter((one) => one.field !== field),
                    )
                  }
                >
                  {messages.common.discard}
                </Button>
              </div>
            ))}
          </div>
          <NoteFields
            names={names}
            values={draft.fields}
            tags={draft.tags}
            errors={errors}
            onField={(name, value) =>
              show({
                ...latest.current,
                fields: new Map(latest.current.fields).set(name, value),
              })
            }
            onTags={(tags) => show({ ...latest.current, tags })}
          />
          <p role="status" className="text-sm font-medium empty:-mb-5">
            {notice}
          </p>
          <p role="alert" className="text-sm text-destructive empty:-mt-5">
            {errors.general}
          </p>
          <Button
            type="submit"
            size="lg"
            className="self-start"
            aria-disabled={isSending}
          >
            {isSending ? messages.common.saving : messages.common.save}
          </Button>
        </UntilStarted>
      </form>
      <FormatHelp />
      <NoteCards
        noteId={note.id}
        noteType={type}
        cards={cards}
        onCards={setCards}
        decks={decks}
        today={day}
        timezone={timezone}
      />
      <Button variant="outline" onClick={() => setIsDeleting(true)}>
        {texts.delete}
      </Button>
      {emptied && (
        <EmptiedCards
          cards={cards.filter(({ id }) => emptied.ids.includes(id))}
          noteType={type}
          decks={decks}
          onClose={() => setEmptied(undefined)}
          onConfirm={() => {
            setEmptied(undefined);
            void send({ ...emptied.update, delete_cards: true }, emptied.sent);
          }}
        />
      )}
      {isDeleting && (
        <DeleteNote
          noteId={note.id}
          cards={cards.length}
          onClose={() => setIsDeleting(false)}
          onGone={leave}
        />
      )}
    </main>
  );
}
