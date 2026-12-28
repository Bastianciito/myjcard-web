"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type SubmitEvent } from "react";

import { FormatHelp } from "@/components/format-help";
import { fieldId, NoteFields } from "@/components/note-fields";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { UntilStarted } from "@/components/until-started";
import { useErrorFocus } from "@/components/use-error-focus";
import { useUnsavedGuard } from "@/components/use-unsaved-guard";
import { apiClient } from "@/lib/api/client";
import type { Deck, NoteType } from "@/lib/api/lists";
import { attempt, type Failure } from "@/lib/api/outcome";
import { fullName } from "@/lib/decks/tree";
import { sameTags, tagsOf, type Values } from "@/lib/notes/draft";
import { NO_ERRORS, noteErrors, type NoteErrors } from "@/lib/notes/errors";
import { DECKS_PATH, notePagePath, NOTES_PATH } from "@/lib/paths";
import { messages } from "@/messages/es";

const { note: texts } = messages;

const OUTDATED = [
  "note_fields_mismatch",
  "note_type_not_found",
  "deck_not_found",
];

export function NewNoteForm({
  decks,
  types,
}: {
  decks: Deck[];
  types: NoteType[];
}) {
  const router = useRouter();
  const [chosenDeck, setChosenDeck] = useState<string>();
  const [chosenType, setChosenType] = useState<string>();
  const [values, setValues] = useState<Values>(new Map());
  const [tags, setTags] = useState("");
  const [keptTags, setKeptTags] = useState<string[]>([]);
  const [errors, setErrors] = useState<NoteErrors>(NO_ERRORS);
  const [created, setCreated] = useState<string>();
  const [isSending, setIsSending] = useState(false);

  const options = decks
    .map(({ id }) => ({ id, label: fullName(decks, id) }))
    .toSorted((one, other) => one.label.localeCompare(other.label, "es"));
  const deck = options.find(({ id }) => id === chosenDeck) ?? options[0];
  const type = types.find(({ id }) => id === chosenType) ?? types[0];
  const names = type?.fields.map(({ name }) => name) ?? [];
  const isDirty =
    [...values.values()].some((value) => value !== "") ||
    !sameTags(tags, keptTags);

  useUnsavedGuard(isDirty);
  useErrorFocus(errors);

  useEffect(() => {
    if (created !== undefined) {
      document.getElementById(fieldId(0))?.focus();
    }
  }, [created]);

  function fail(failure: Failure, sentTags: string[]) {
    setErrors(noteErrors(failure, names[0], sentTags));
    if (OUTDATED.includes(failure.code)) {
      router.refresh();
    }
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSending || deck === undefined || type === undefined) {
      return;
    }
    const sent = new Map(names.map((name) => [name, values.get(name) ?? ""]));
    const sentText = tags;
    const sentTags = tagsOf(sentText);
    setIsSending(true);
    setErrors(NO_ERRORS);
    setCreated(undefined);
    const outcome = await attempt(() =>
      apiClient().POST("/api/v1/decks/{deck_id}/notes", {
        params: { path: { deck_id: deck.id } },
        body: {
          note_type: type.id,
          fields: Object.fromEntries(sent),
          tags: sentTags,
        },
      }),
    );
    setIsSending(false);
    if (!outcome.ok) {
      fail(outcome.failure, sentTags);
      return;
    }
    const saved = outcome.data.tags;
    setValues(
      (current) =>
        new Map(
          [...current].filter(
            ([name, value]) => sent.has(name) && sent.get(name) !== value,
          ),
        ),
    );
    setKeptTags(saved);
    setTags((current) => (current === sentText ? saved.join(" ") : current));
    setCreated(outcome.data.id);
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col items-start gap-6 px-4 py-6">
      <Link href={NOTES_PATH} className="text-sm underline underline-offset-4">
        {texts.back}
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">
        {texts.newHeading}
      </h1>
      {deck === undefined && (
        <>
          <p>{texts.needsDeck}</p>
          <Link href={DECKS_PATH} className="underline underline-offset-4">
            {texts.goToDecks}
          </Link>
        </>
      )}
      {type === undefined && <p>{texts.needsType}</p>}
      {type !== undefined && (deck !== undefined || isDirty) && (
        <>
          <form
            noValidate
            onSubmit={submit}
            className="flex w-full flex-col gap-5"
          >
            <UntilStarted>
              <div className="flex flex-col gap-2">
                <label htmlFor="note-deck" className="text-sm font-medium">
                  {texts.deck}
                </label>
                <Select
                  id="note-deck"
                  value={deck?.id ?? ""}
                  onChange={(event) => setChosenDeck(event.target.value)}
                >
                  {options.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor="note-type" className="text-sm font-medium">
                  {texts.type}
                </label>
                <Select
                  id="note-type"
                  value={type.id}
                  onChange={(event) => {
                    setChosenType(event.target.value);
                    setErrors(NO_ERRORS);
                  }}
                >
                  {types.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </Select>
              </div>
              <NoteFields
                names={names}
                values={values}
                tags={tags}
                errors={errors}
                onField={(name, value) =>
                  setValues((current) => new Map(current).set(name, value))
                }
                onTags={setTags}
              />
              <div
                role="status"
                className="flex flex-wrap gap-x-3 text-sm font-medium empty:-mb-5"
              >
                {created !== undefined && (
                  <>
                    <p>{texts.created}</p>
                    <Link
                      href={notePagePath(created)}
                      className="underline underline-offset-4"
                    >
                      {texts.seeCreated}
                    </Link>
                  </>
                )}
              </div>
              <p role="alert" className="text-sm text-destructive empty:-mt-5">
                {errors.general}
              </p>
              <Button
                type="submit"
                size="lg"
                className="self-start"
                aria-disabled={isSending}
              >
                {isSending ? messages.common.saving : texts.create}
              </Button>
            </UntilStarted>
          </form>
          <FormatHelp />
        </>
      )}
    </main>
  );
}
