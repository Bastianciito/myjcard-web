import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import NotePage, { metadata } from "@/app/(app)/notes/[id]/page";
import { messages } from "@/messages/es";

import { uuid, type FakeState } from "../../support/fake-api";
import { noteId } from "../../support/fake-notes";
import { description } from "../../support/described";
import { holdAnswer, holdNext, refuseNext } from "../../support/held";
import {
  box,
  click,
  closed,
  confirm,
  inDialog,
  notesState,
  shows,
  type,
} from "../../support/note-pages";
import { stubApi } from "../../support/stub-api";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));
const notFound = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("not found");
  }),
);
const replacePage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/navigation", () => ({ replacePage }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  redirect: vi.fn(),
  notFound,
}));

let api: ReturnType<typeof stubApi>;
let state: FakeState;

const openPage = async (id: string) =>
  render(await NotePage({ params: Promise.resolve({ id }) }));

async function open(number = 1) {
  state = notesState();
  api = stubApi(state);
  await openPage(noteId(number));
}

const stored = (index = 0) => state.notes[index]!;
const save = () => click(messages.common.save);
const elsewhere = (changes: Record<string, string>, tags?: string[]) =>
  Object.assign(stored(), {
    fields: { ...stored().fields, ...changes },
    tags: tags ?? stored().tags,
    version: stored().version + 1,
  });
const invalid = (label: string) =>
  waitFor(() => expect(box(label).getAttribute("aria-invalid")).toBe("true"));

beforeEach(() => {
  router.refresh.mockClear();
  router.replace.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WP-111 AC4 editing fields and tags", () => {
  it("wp111_ac4_shows_the_fields_of_the_type_in_order_with_the_tags", async () => {
    await open();
    expect(metadata.title).toBe(messages.note.editTitle);
    expect(box("Anverso").value).toBe("perro");
    expect(box("Reverso").value).toBe("inu");
    expect(box(messages.note.tags).value).toBe("n5");
    expect(
      screen.getByText(messages.note.typeOf("Básica + inversa")),
    ).toBeDefined();
  });

  it("wp111_ac4_saving_sends_only_what_changed_with_if_match", async () => {
    await open();
    type("Reverso", "いぬ");
    save();
    await shows(messages.note.saved);
    expect(api.changes()).toEqual([
      {
        method: "PATCH",
        path: `/api/v1/notes/${noteId(1)}`,
        ifMatch: '"1"',
        body: { fields: { Reverso: "いぬ" } },
      },
    ]);
  });

  it("wp111_ac4_tags_are_sent_whole_and_shown_as_saved", async () => {
    await open();
    type(messages.note.tags, "n5 Animales");
    save();
    await shows(messages.note.saved);
    expect(api.changes()[0]?.body).toEqual({ tags: ["n5", "Animales"] });
    expect(box(messages.note.tags).value).toBe("n5 animales");
  });

  it("wp111_ac4_a_second_save_uses_the_new_version", async () => {
    await open();
    type("Reverso", "uno");
    save();
    await shows(messages.note.saved);
    type("Reverso", "dos");
    save();
    await waitFor(() => expect(api.changes()).toHaveLength(2));
    expect(api.changes()[1]?.ifMatch).toBe('"2"');
  });

  it("wp111_ac4_saving_without_changes_sends_nothing", async () => {
    await open();
    save();
    await shows(messages.note.unchanged);
    expect(api.changes()).toEqual([]);
  });

  it("wp111_ac4_a_duplicate_shows_next_to_the_first_field", async () => {
    await open();
    refuseNext("PATCH", 409, "duplicate_note");
    type("Anverso", "gato");
    save();
    await invalid("Anverso");
    expect(description(box("Anverso"))).toContain(messages.note.duplicate);
  });

  it("wp111_ac4_an_unknown_note_is_not_found", async () => {
    stubApi(notesState());
    await expect(openPage(noteId(77))).rejects.toThrow("not found");
  });

  it("wp111_ac4_an_address_that_is_no_id_is_not_found", async () => {
    stubApi(notesState());
    refuseNext("GET", 422, "validation_error");
    await expect(openPage("nothing")).rejects.toThrow("not found");
  });
});

describe("WP-111 AC4 deleting a note", () => {
  it("wp111_ac4_deleting_says_what_is_lost_first", async () => {
    await open();
    click(messages.note.delete);
    expect(inDialog().getByText(messages.note.deleteWarning(2))).toBeDefined();
    confirm(messages.common.cancel);
    await closed();
    expect(api.changes()).toEqual([]);
  });

  it("wp111_ac4_a_deleted_note_leads_back_to_the_list", async () => {
    await open();
    click(messages.note.delete);
    confirm(messages.common.delete);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/notes"));
    expect(api.changes()[0]?.method).toBe("DELETE");
    expect(state.notes).toHaveLength(1);
  });

  it("wp111_ac4_a_note_already_deleted_leads_back_too", async () => {
    await open();
    state.notes = [];
    click(messages.note.delete);
    confirm(messages.common.delete);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/notes"));
  });

  it("wp111_ac4_a_failed_delete_says_why", async () => {
    await open();
    api.control.isOffline = true;
    click(messages.note.delete);
    confirm(messages.common.delete);
    await shows(messages.problems.offline);
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe("WP-111 AC5 an edit that empties cards", () => {
  async function emptySecondCard() {
    await open(2);
    type("Texto", "{{c1::uno}} y dos");
    save();
    await screen.findByRole("dialog");
  }

  it.each([messages.note.tags, "Extra"])(
    "wp111_ac6_confirming_emptied_cards_keeps_later_input_in_%s",
    async (label) => {
      await open(2);
      const secondId = stored(1).cards[1]!.id;
      const answer = holdAnswer("PATCH", "/notes/");
      type("Texto", "{{c1::uno}} y dos");
      save();
      await waitFor(() => expect(api.changes()).toHaveLength(1));
      type(label, "extra");
      await answer.release();
      await screen.findByRole("dialog");
      confirm(messages.note.emptiedConfirm);
      await shows(messages.note.saved);
      expect(api.changes()[1]?.body).toEqual({
        fields: { Texto: "{{c1::uno}} y dos" },
        delete_cards: [secondId],
      });
      expect(box(label).value).toBe("extra");
      expect(router.refresh).not.toHaveBeenCalled();
      const unload = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(unload);
      expect(unload.defaultPrevented).toBe(true);
      save();
      await waitFor(() => expect(api.changes()).toHaveLength(3));
      expect(api.changes()[2]?.body).toEqual(
        label === "Extra"
          ? { fields: { Extra: "extra" } }
          : { tags: ["extra"] },
      );
    },
  );

  it("wp114_each_422_replaces_the_confirmed_ids_and_keeps_later_edits", async () => {
    await emptySecondCard();
    const oldId = stored(1).cards[1]!.id;
    Object.assign(stored(1).cards[1]!, { id: uuid(555), ord: 3 });
    const answer = holdAnswer("PATCH", "/notes/");
    confirm(messages.note.emptiedConfirm);
    await waitFor(() => expect(api.changes()).toHaveLength(2));
    type("Extra", "later");
    await answer.release();
    await screen.findByRole("dialog");
    expect(inDialog().getByText(/Hueco 3/)).toBeDefined();
    expect(inDialog().queryByText(/Hueco 2/)).toBeNull();
    expect(stored(1).cards).toHaveLength(2);
    confirm(messages.note.emptiedConfirm);
    await shows(messages.note.saved);
    const fields = { Texto: "{{c1::uno}} y dos" };
    expect(api.changes().map(({ body }) => body)).toEqual([
      { fields },
      { fields, delete_cards: [oldId] },
      { fields, delete_cards: [uuid(555)] },
    ]);
    expect(box("Extra").value).toBe("later");
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("wp111_ac5_names_the_cards_and_says_their_history_is_lost", async () => {
    await emptySecondCard();
    expect(
      inDialog()
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Hueco 2 (Japonés::Kanji)"]);
    expect(inDialog().getByText(messages.note.emptiedHistory)).toBeDefined();
    expect(api.changes().map(({ body }) => body)).toEqual([
      { fields: { Texto: "{{c1::uno}} y dos" } },
    ]);
    expect(stored(1).cards).toHaveLength(2);
  });

  it("wp111_ac5_a_card_that_cannot_be_read_again_is_not_confirmed", async () => {
    await open(2);
    stored(1).cards[1]!.id = uuid(555);
    refuseNext("GET", 500, "internal_error", "/notes/");
    type("Texto", "{{c1::uno}} y dos");
    save();
    await shows(messages.problems.server);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(box("Texto").value).toBe("{{c1::uno}} y dos");
    expect(api.changes()).toHaveLength(1);
  });

  it("wp111_ac5_a_card_still_unknown_after_reading_again_is_not_confirmed", async () => {
    await open(2);
    stored(1).cards[1]!.id = uuid(555);
    const read = holdNext("GET", "/notes/");
    type("Texto", "{{c1::uno}} y dos");
    save();
    await waitFor(() => expect(api.changes()).toHaveLength(1));
    stored(1).cards[1]!.id = uuid(556);
    await read.release();
    await shows(messages.problems.other);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("wp111_ac5_delete_cards_is_sent_only_after_confirming", async () => {
    await emptySecondCard();
    const secondId = stored(1).cards[1]!.id;
    confirm(messages.note.emptiedConfirm);
    await shows(messages.note.saved);
    await closed();
    expect(api.changes()[1]).toMatchObject({
      ifMatch: '"1"',
      body: {
        fields: { Texto: "{{c1::uno}} y dos" },
        delete_cards: [secondId],
      },
    });
    expect(screen.queryByRole("group", { name: "Hueco 2" })).toBeNull();
  });

  it("wp111_ac5_cancelling_keeps_the_text_and_asks_again_next_time", async () => {
    await emptySecondCard();
    confirm(messages.common.cancel);
    await closed();
    expect(box("Texto").value).toBe("{{c1::uno}} y dos");
    save();
    await screen.findByRole("dialog");
    expect(
      api.changes().every(({ body }) => !("delete_cards" in (body as object))),
    ).toBe(true);
  });

  it("wp111_ac5_an_edit_with_no_card_left_is_refused", async () => {
    await open(2);
    type("Texto", "nada");
    save();
    await shows(messages.problems.note_without_cards);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("WP-111 AC6 unsaved text survives", () => {
  it("wp111_ac6_a_412_reads_again_keeps_my_text_and_says_what_changed", async () => {
    await open();
    type("Reverso", "mío");
    elsewhere({ Anverso: "suyo", Reverso: "otro" }, ["n4"]);
    save();
    const status = await screen.findByText(messages.note.changedElsewhere);
    const notice = status.parentElement?.textContent;
    expect(notice).toContain(messages.note.changedValue("Anverso"));
    expect(notice).toContain("suyo");
    expect(notice).toContain(messages.note.changedValue("Reverso"));
    expect(notice).toContain("otro");
    expect(notice).toContain(messages.note.keptMine);
    expect(box("Anverso").value).toBe("suyo");
    expect(box("Reverso").value).toBe("mío");
    expect(box(messages.note.tags).value).toBe("n4");
    expect(api.changes()).toHaveLength(1);
    save();
    await shows(messages.note.saved);
    expect(api.changes()[1]).toMatchObject({
      ifMatch: '"2"',
      body: { fields: { Reverso: "mío" } },
    });
    expect(screen.queryByText(messages.note.changedElsewhere)).toBeNull();
  });

  it("wp111_ac6_a_412_without_a_visible_difference_says_so", async () => {
    await open();
    type("Reverso", "mío");
    elsewhere({});
    save();
    await shows(messages.note.changedNothingVisible);
  });

  it("wp111_ac6_a_renamed_field_does_not_lose_my_text", async () => {
    await open();
    type("Reverso", "mío");
    Object.assign(stored(), {
      fields: { Anverso: "perro", Dorso: "inu" },
      version: 2,
    });
    state.noteTypes[1]!.fields[1]!.name = "Dorso";
    save();
    await shows(messages.note.removedField("Reverso"));
    expect(screen.getByText("mío")).toBeDefined();
    expect(box("Dorso").value).toBe("inu");
  });

  function renameSecondField() {
    Object.assign(stored(), {
      fields: { Anverso: "perro", Dorso: "inu" },
      version: stored().version + 1,
    });
    state.noteTypes[1]!.fields[1]!.name = "Dorso";
    state.noteTypes[1]!.templates[1]!.front = "Dorso";
  }

  it("wp111_ac6_the_text_of_a_removed_field_stays_until_discarded", async () => {
    await open();
    type("Reverso", "mío");
    type("Anverso", "gato");
    renameSecondField();
    save();
    await shows(messages.note.removedField("Reverso"));
    save();
    await shows(messages.note.saved);
    expect(screen.getByText("mío")).toBeDefined();
    click(messages.note.discardOf("Reverso"));
    expect(screen.queryByText("mío")).toBeNull();
  });

  it("wp111_ac6_the_text_of_a_removed_field_is_guarded", async () => {
    await open();
    type("Reverso", "mío");
    renameSecondField();
    save();
    await shows(messages.note.removedField("Reverso"));
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
  });

  it("wp111_ac6_a_412_keeps_tags_of_mine", async () => {
    await open();
    type(messages.note.tags, "mía");
    elsewhere({}, ["suya"]);
    save();
    await shows(messages.note.changedElsewhere);
    expect(box(messages.note.tags).value).toBe("mía");
  });

  it("wp111_ac6_text_typed_while_a_412_is_read_is_kept", async () => {
    await open();
    type("Reverso", "mío");
    elsewhere({ Anverso: "suyo" });
    const read = holdNext("GET", "/notes/");
    save();
    await waitFor(() => expect(api.changes()).toHaveLength(1));
    type("Reverso", "mío y más");
    await read.release();
    await shows(messages.note.changedElsewhere);
    expect(box("Reverso").value).toBe("mío y más");
  });

  it("wp111_ac4_a_double_press_deletes_once", async () => {
    await open();
    const answer = holdAnswer("DELETE", "/notes/");
    click(messages.note.delete);
    confirm(messages.common.delete);
    confirm(messages.common.deleting);
    await answer.release();
    expect(api.changes()).toHaveLength(1);
  });

  it("wp111_ac6_a_note_deleted_elsewhere_keeps_my_text", async () => {
    await open();
    type("Reverso", "mío");
    state.notes = [];
    save();
    await shows(messages.note.gone);
    expect(box("Reverso").value).toBe("mío");
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("wp111_ac6_a_network_error_keeps_the_text", async () => {
    await open();
    type("Reverso", "mío");
    api.control.isOffline = true;
    save();
    await shows(messages.problems.offline);
    expect(box("Reverso").value).toBe("mío");
  });

  it("wp111_ac6_a_401_with_a_good_session_keeps_the_text", async () => {
    await open();
    type("Reverso", "mío");
    refuseNext("PATCH", 401, "unauthorized");
    save();
    await shows(messages.problems.unauthorized);
    expect(box("Reverso").value).toBe("mío");
    expect(replacePage).not.toHaveBeenCalled();
  });
});

describe("WP-111 AC8 text stays text", () => {
  it("wp111_ac8_html_and_media_of_a_note_are_shown_as_written", async () => {
    state = notesState();
    const written =
      "<img src=x onerror=alert(1)> ![gato](media:0190a000-0000-7000-8000-000000000001)";
    stored().fields.Anverso = written;
    stubApi(state);
    const view = await openPage(noteId(1));
    expect(box("Anverso").value).toBe(written);
    expect(view.container.querySelector("img, audio, iframe")).toBeNull();
  });
});
