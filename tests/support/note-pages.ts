import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect } from "vitest";

import { deck, sampleState, uuid, type FakeState } from "./fake-api";
import { note, noteTypes } from "./fake-notes";

export const [BASIC, REVERSIBLE, CLOZE] = noteTypes();

export function notesState(changes: Partial<FakeState> = {}): FakeState {
  return {
    ...sampleState(),
    notes: [
      note(1, REVERSIBLE!, ["perro", "inu"], uuid(2), { tags: ["n5"] }),
      note(2, CLOZE!, ["{{c1::uno}} y {{c2::dos}}", ""], uuid(3)),
    ],
    ...changes,
  };
}

export const otherDeck = () => deck(5, "Francés");

export const box = (label: string) =>
  screen.getByLabelText<HTMLTextAreaElement>(label, { exact: true });

export const type = (label: string, value: string) =>
  fireEvent.change(box(label), { target: { value } });

export const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

export const inDialog = () => within(screen.getByRole("dialog"));

export const confirm = (name: string) =>
  fireEvent.click(inDialog().getByRole("button", { name }));

export const closed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

export const shows = (text: string | RegExp) => screen.findByText(text);
