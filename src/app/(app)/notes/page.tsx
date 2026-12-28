import type { Metadata } from "next";
import Form from "next/form";
import { headers } from "next/headers";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import { allNoteTypes } from "@/lib/api/lists";
import { attempt, type Failure } from "@/lib/api/outcome";
import { searchExcess } from "@/lib/notes/search";
import {
  NEW_NOTE_PATH,
  notePagePath,
  NOTES_PATH,
  searchPath,
} from "@/lib/paths";
import { messages } from "@/messages/es";

import { RetrySearch } from "./retry-search";
import { SearchHelp } from "./search-help";

export const metadata: Metadata = { title: messages.notes.title };

const PAGE_SIZE = 50;

const { notes: texts } = messages;

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function searchFault({ errors }: Failure): number | undefined {
  const found = /(\d+)$/.exec(errors[0]?.msg ?? "")?.[1];
  return found === undefined ? undefined : Number(found);
}

function invalidText(failure: Failure, q: string): string {
  const at = searchFault(failure);
  const excess = searchExcess(q, at);
  if (excess === "length") {
    return texts.longSearch;
  }
  if (excess === "conditions") {
    return texts.crowdedSearch;
  }
  return texts.invalidSearch(at === undefined ? undefined : at + 1);
}

function Refused({ failure, q }: { failure: Failure; q: string }) {
  const isWritten = failure.code === "invalid_search";
  const isStale = failure.code === "invalid_cursor";
  const text = isWritten
    ? invalidText(failure, q)
    : isStale
      ? texts.staleCursor
      : failure.code === "search_too_slow"
        ? texts.slowSearch
        : failure.code === "conflict"
          ? texts.busySearch
          : texts.failed;
  return (
    <div className="flex flex-col items-start gap-3">
      <p id="search-problem" role="alert" className="text-destructive">
        {text}
      </p>
      {isStale && (
        <Link
          href={searchPath(q)}
          prefetch={false}
          className="underline underline-offset-4"
        >
          {texts.firstPage}
        </Link>
      )}
      {!isStale && !isWritten && <RetrySearch />}
    </div>
  );
}

async function search(q: string, cursor: string | undefined) {
  const [found, types] = await Promise.all([
    attempt(() =>
      apiClient().GET("/api/v1/notes", {
        params: {
          query: {
            limit: PAGE_SIZE,
            ...(q !== "" && { q }),
            ...(cursor !== undefined && { cursor }),
          },
        },
      }),
    ),
    allNoteTypes(),
  ]);
  const typeNames = new Map(
    (types.ok ? types.data : []).map(({ id, name }) => [id, name]),
  );
  return { found, typeNames };
}

export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const params = await searchParams;
  const q = first(params.q) ?? "";
  const cursor = first(params.cursor);
  const site = (await headers()).get("sec-fetch-site");
  const pending = site === "cross-site" || site === "same-site";
  const SearchForm = pending ? "form" : Form;
  const result = pending ? undefined : await search(q, cursor);
  const found = result?.found;
  const isWrong =
    found !== undefined && !found.ok && found.failure.code === "invalid_search";
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          {texts.heading}
        </h1>
        <Button asChild>
          <Link href={NEW_NOTE_PATH}>{texts.create}</Link>
        </Button>
      </div>
      <SearchForm
        key={q}
        action={NOTES_PATH}
        role="search"
        className="flex flex-col gap-2"
      >
        <label htmlFor="note-search" className="text-sm font-medium">
          {texts.searchLabel}
        </label>
        <div className="flex gap-2">
          <Input
            id="note-search"
            type="search"
            name="q"
            defaultValue={q}
            autoComplete="off"
            autoCapitalize="none"
            aria-invalid={isWrong}
            aria-describedby={isWrong ? "search-problem" : undefined}
          />
          <Button type="submit" variant="outline" size="lg">
            {texts.search}
          </Button>
        </div>
        {q !== "" && (
          <Link
            href={NOTES_PATH}
            className="self-start text-sm underline underline-offset-4"
          >
            {texts.clear}
          </Link>
        )}
      </SearchForm>
      <SearchHelp />
      {!found ? (
        <p>{texts.pendingSearch}</p>
      ) : !found.ok ? (
        <Refused failure={found.failure} q={q} />
      ) : found.data.items.length === 0 ? (
        <p className="text-muted-foreground">
          {cursor !== undefined
            ? texts.noMore
            : q === ""
              ? texts.empty
              : texts.noResults}
        </p>
      ) : (
        <ul aria-label={texts.heading} className="flex flex-col gap-2">
          {found.data.items.map((note) => (
            <li
              key={note.id}
              className="flex flex-col gap-1 rounded-md border p-3"
            >
              <Link
                href={notePagePath(note.id)}
                prefetch={false}
                dir="auto"
                className="line-clamp-3 font-medium break-words underline-offset-4 hover:underline"
              >
                {note.sort_field || texts.noText}
              </Link>
              <p className="text-sm break-words text-muted-foreground">
                {result.typeNames.get(note.note_type_id)}
              </p>
              {note.tags.length > 0 && (
                <p className="text-sm break-all text-muted-foreground">
                  {texts.tags}: {note.tags.join(" ")}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {found?.ok &&
        (cursor !== undefined || found.data.next_cursor !== null) && (
          <nav aria-label={texts.pages} className="flex flex-wrap gap-4">
            {cursor !== undefined && (
              <Link
                href={searchPath(q)}
                prefetch={false}
                className="underline underline-offset-4"
              >
                {texts.firstPage}
              </Link>
            )}
            {found.data.next_cursor !== null && (
              <Link
                href={searchPath(q, found.data.next_cursor)}
                prefetch={false}
                className="underline underline-offset-4"
              >
                {texts.nextPage}
              </Link>
            )}
          </nav>
        )}
    </main>
  );
}
