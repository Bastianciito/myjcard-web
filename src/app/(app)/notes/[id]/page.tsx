import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { apiClient } from "@/lib/api/client";
import { allDecks, required } from "@/lib/api/lists";
import { attempt, type Outcome } from "@/lib/api/outcome";
import { userTimezone } from "@/lib/auth";
import { messages } from "@/messages/es";

import { NoteScreen } from "./note-screen";

export const metadata: Metadata = { title: messages.note.editTitle };

function found<Data>(outcome: Outcome<Data>, what: string): Data {
  if (!outcome.ok && [404, 422].includes(outcome.failure.status)) {
    notFound();
  }
  return required(outcome, what);
}

export default async function NotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const note = found(
    await attempt(() =>
      apiClient().GET("/api/v1/notes/{note_id}", {
        params: { path: { note_id: id } },
      }),
    ),
    "the note",
  );
  const [type, decks, timezone] = await Promise.all([
    attempt(() =>
      apiClient().GET("/api/v1/note-types/{note_type_id}", {
        params: { path: { note_type_id: note.note_type_id } },
      }),
    ),
    allDecks(),
    userTimezone(),
  ]);
  return (
    <NoteScreen
      key={note.id}
      note={note}
      noteType={found(type, "the note type")}
      decks={required(decks, "the decks")}
      timezone={timezone}
    />
  );
}
