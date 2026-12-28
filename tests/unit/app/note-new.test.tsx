import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import NewNotePage, { metadata } from "@/app/(app)/notes/new/page";
import { messages } from "@/messages/es";

import { emptyState, uuid, type FakeState } from "../../support/fake-api";
import { CLOZE_ID, noteId, REVERSIBLE_ID } from "../../support/fake-notes";
import { description } from "../../support/described";
import { holdAnswer, holdNext, refuseNext } from "../../support/held";
import { box, click, notesState, shows, type } from "../../support/note-pages";
import { stubApi } from "../../support/stub-api";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/lib/navigation", () => ({ replacePage: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  redirect: vi.fn(),
}));

let api: ReturnType<typeof stubApi>;
let state: FakeState;

async function open(changes: Partial<FakeState> = {}) {
  state = { ...notesState(), ...changes };
  api = stubApi(state);
  render(await NewNotePage());
}

const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const add = () => click(messages.note.create);
const invalid = (label: string) =>
  waitFor(() => expect(box(label).getAttribute("aria-invalid")).toBe("true"));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WP-111 AC3 a new note", () => {
  it("wp111_ac3_sends_the_type_every_field_and_the_tags_to_the_deck", async () => {
    await open();
    expect(metadata.title).toBe(messages.note.newTitle);
    choose(messages.note.deck, uuid(3));
    choose(messages.note.type, REVERSIBLE_ID);
    type("Anverso", "gato\nnegro");
    type(messages.note.tags, "  N5  animales ");
    add();
    await shows(messages.note.created);
    expect(api.changes()).toEqual([
      {
        method: "POST",
        path: `/api/v1/decks/${uuid(3)}/notes`,
        ifMatch: null,
        body: {
          note_type: REVERSIBLE_ID,
          fields: { Anverso: "gato\nnegro", Reverso: "" },
          tags: ["N5", "animales"],
        },
      },
    ]);
  });

  it("wp111_ac3_the_fields_follow_the_type_and_keep_text_of_the_same_name", async () => {
    await open();
    type("Anverso", "gato");
    choose(messages.note.type, CLOZE_ID);
    expect(screen.queryByLabelText("Anverso")).toBeNull();
    expect(box("Texto").value).toBe("");
    choose(messages.note.type, REVERSIBLE_ID);
    expect(box("Anverso").value).toBe("gato");
  });

  it("wp111_ac3_the_next_note_keeps_deck_type_and_tags", async () => {
    await open();
    choose(messages.note.deck, uuid(3));
    choose(messages.note.type, REVERSIBLE_ID);
    type("Anverso", "gato");
    type("Reverso", "neko");
    type(messages.note.tags, "n5");
    add();
    await shows(messages.note.created);
    expect(box("Anverso").value).toBe("");
    expect(box("Reverso").value).toBe("");
    expect(box(messages.note.tags).value).toBe("n5");
    expect(
      screen.getByLabelText<HTMLSelectElement>(messages.note.deck).value,
    ).toBe(uuid(3));
    expect(
      screen.getByLabelText<HTMLSelectElement>(messages.note.type).value,
    ).toBe(REVERSIBLE_ID);
    expect(document.activeElement).toBe(box("Anverso"));
    expect(
      screen
        .getByRole("link", { name: messages.note.seeCreated })
        .getAttribute("href"),
    ).toBe(`/notes/${state.notes.at(-1)?.id}`);
    expect(noteId(1)).not.toBe(state.notes.at(-1)?.id);
  });

  it("wp111_ac6_tags_typed_while_a_note_is_saved_are_kept", async () => {
    await open();
    type("Anverso", "gato");
    type(messages.note.tags, "n5");
    const answer = holdAnswer("POST", "/notes");
    add();
    type(messages.note.tags, "n5 otra");
    await answer.release();
    await shows(messages.note.created);
    expect(box(messages.note.tags).value).toBe("n5 otra");
  });

  it("wp111_ac3_a_duplicate_shows_next_to_the_first_field", async () => {
    await open();
    choose(messages.note.type, REVERSIBLE_ID);
    type("Anverso", "perro");
    add();
    await invalid("Anverso");
    expect(description(box("Anverso"))).toContain(messages.note.duplicate);
    expect(document.activeElement).toBe(box("Anverso"));
    expect(box("Anverso").value).toBe("perro");
  });

  it("wp111_ac3_an_error_of_a_field_shows_next_to_it", async () => {
    await open();
    type("Anverso", "gato");
    type("Reverso", "a".repeat(20_001));
    add();
    await invalid("Reverso");
    expect(description(box("Reverso"))).toContain(messages.note.fieldTooLong);
    expect(box("Anverso").getAttribute("aria-invalid")).toBe("false");
    expect(screen.getByRole("alert").textContent).toContain(
      messages.note.checkFields,
    );
  });

  it("wp111_ac3_a_wrong_tag_is_named_next_to_the_tags", async () => {
    await open();
    type("Anverso", "gato");
    type(messages.note.tags, `ok ${"x".repeat(101)}`);
    add();
    await invalid(messages.note.tags);
    expect(description(box(messages.note.tags))).toContain(
      messages.note.tagInvalid("x".repeat(101)),
    );
  });

  it("wp111_ac3_too_many_tags_show_next_to_the_tags", async () => {
    await open();
    type("Anverso", "gato");
    type(
      messages.note.tags,
      Array.from({ length: 51 }, (_, index) => `t${index}`).join(" "),
    );
    add();
    await invalid(messages.note.tags);
    expect(description(box(messages.note.tags))).toContain(
      messages.note.tooManyTags,
    );
  });

  it("wp111_ac3_a_note_without_cards_is_explained", async () => {
    await open();
    add();
    await shows(messages.problems.note_without_cards);
  });

  it("wp111_ac3_changed_fields_of_the_type_are_read_again", async () => {
    await open();
    type("Anverso", "gato");
    refuseNext("POST", 422, "note_fields_mismatch");
    add();
    await shows(messages.problems.note_fields_mismatch);
    expect(refresh).toHaveBeenCalled();
    expect(box("Anverso").value).toBe("gato");
  });

  it("wp111_ac3_a_second_press_sends_nothing_more", async () => {
    await open();
    type("Anverso", "gato");
    const held = holdNext("POST");
    add();
    click(messages.common.saving);
    await held.release();
    expect(api.changes()).toHaveLength(1);
  });

  it("wp111_ac3_text_typed_while_saving_is_not_thrown_away", async () => {
    await open();
    type("Anverso", "gato");
    const held = holdNext("POST");
    add();
    type("Anverso", "otro gato");
    await held.release();
    await shows(messages.note.created);
    expect(box("Anverso").value).toBe("otro gato");
  });

  it("wp111_ac3_without_decks_it_says_to_create_one", async () => {
    await open(emptyState());
    expect(screen.getByText(messages.note.needsDeck)).toBeDefined();
    expect(
      screen
        .getByRole("link", { name: messages.note.goToDecks })
        .getAttribute("href"),
    ).toBe("/decks");
  });
});

describe("WP-111 AC6 a new note that could not be saved", () => {
  it("wp111_ac6_a_network_error_keeps_the_text", async () => {
    await open();
    type("Anverso", "gato");
    api.control.isOffline = true;
    add();
    await shows(messages.problems.offline);
    expect(box("Anverso").value).toBe("gato");
  });

  it("wp111_ac6_a_401_with_a_good_session_keeps_the_text", async () => {
    await open();
    type("Anverso", "gato");
    refuseNext("POST", 401, "unauthorized");
    add();
    await shows(messages.problems.unauthorized);
    expect(box("Anverso").value).toBe("gato");
    expect(api.changes()).toEqual([]);
  });
});
