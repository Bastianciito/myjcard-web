import type { Metadata } from "next";

import { allDecks, allNoteTypes, required } from "@/lib/api/lists";
import { messages } from "@/messages/es";

import { NewNoteForm } from "./new-note-form";

export const metadata: Metadata = { title: messages.note.newTitle };

export default async function NewNotePage() {
  const [decks, types] = await Promise.all([allDecks(), allNoteTypes()]);
  return (
    <NewNoteForm
      decks={required(decks, "the decks")}
      types={required(types, "the note types")}
    />
  );
}
