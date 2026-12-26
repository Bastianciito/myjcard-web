import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
  type RenderResult,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import DecksPage, { metadata } from "@/app/(app)/decks/page";
import { messages } from "@/messages/es";

import {
  emptyState,
  sampleState,
  uuid,
  type FakeState,
} from "../../support/fake-api";
import { description } from "../../support/described";
import { holdNext, pressEscapeBeforeItsEvent } from "../../support/held";
import { stubApi } from "../../support/stub-api";

const refresh = vi.hoisted(() => vi.fn());
const replacePage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/navigation", () => ({ replacePage }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  redirect: vi.fn(),
}));

let state: FakeState;
let api: ReturnType<typeof stubApi>;
let view: RenderResult;

async function open(changes: Partial<FakeState> = {}) {
  state = { ...sampleState(), ...changes };
  api = stubApi(state);
  view = render(await DecksPage());
}

const row = (name: string) => screen.getByRole("group", { name });
const action = (name: string, label: string) =>
  within(row(name)).getByRole("button", { name: label });
const dialog = () => screen.getByRole("dialog");
const inDialog = () => within(dialog());

function type(label: string, value: string) {
  fireEvent.change(inDialog().getByLabelText(label), { target: { value } });
}

function confirm(label: string) {
  fireEvent.click(inDialog().getByRole("button", { name: label }));
}

const closed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

beforeEach(() => {
  replacePage.mockClear();
  refresh.mockReset();
  refresh.mockImplementation(() => {
    const shown = view;
    void DecksPage().then((page) => shown.rerender(page));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WP-110 AC3 the deck tree with its counters", () => {
  it("wp110_ac3_counters_come_from_one_request_for_all_decks", async () => {
    await open();
    expect(api.sent.map(({ path }) => path).sort()).toEqual([
      "/api/v1/decks",
      "/api/v1/decks/stats",
    ]);
    const counters = within(row("Japonés"));
    expect(counters.getByText("Nuevas").parentElement?.textContent).toBe(
      "Nuevas12",
    );
    expect(counters.getByText("Aprendiendo").parentElement?.textContent).toBe(
      "Aprendiendo3",
    );
    expect(counters.getByText("Repaso").parentElement?.textContent).toBe(
      "Repaso40",
    );
    expect(metadata.title).toBe(messages.decks.title);
  });

  it("wp110_ac3_each_deck_links_to_its_detail_and_subdecks_are_nested", async () => {
    await open();
    const link = screen.getByRole("link", { name: "Vocabulario" });
    expect(link.getAttribute("href")).toBe(`/decks/${uuid(2)}`);
    const parent = screen.getByRole("link", { name: "Japonés" }).closest("li");
    const nested = within(parent as HTMLElement).getByRole("list");
    expect(nested.contains(link)).toBe(true);
  });

  it("wp110_ac3_without_decks_it_says_how_to_start", async () => {
    await open(emptyState());
    expect(screen.getByText(messages.decks.empty)).toBeDefined();
  });

  it("wp110_ac3_a_failed_read_reaches_the_error_page", async () => {
    stubApi(sampleState()).control.isOffline = true;
    await expect(DecksPage()).rejects.toThrow("could not be read: 0");
  });
});

describe("WP-110 AC3 create, rename, move and delete", () => {
  it("wp110_ac3_a_new_deck_appears_in_the_tree", async () => {
    await open();
    fireEvent.click(
      screen.getByRole("button", { name: messages.decks.create }),
    );
    type(messages.decks.name, "Alemán");
    confirm(messages.decks.createSubmit);
    await closed();
    expect(api.changes()).toEqual([
      expect.objectContaining({ method: "POST", body: { name: "Alemán" } }),
    ]);
    expect(await screen.findByRole("link", { name: "Alemán" })).toBeDefined();
  });

  it("wp110_ac3_a_subdeck_is_created_inside_its_deck", async () => {
    await open();
    fireEvent.click(action("Inglés", messages.decks.addSubdeck));
    type(messages.decks.name, "Verbos");
    confirm(messages.decks.createSubmit);
    await closed();
    expect(api.changes()[0]?.body).toEqual({
      name: "Verbos",
      parent_id: uuid(4),
    });
  });

  it("wp110_ac3_renaming_sends_only_the_name_with_if_match", async () => {
    await open();
    fireEvent.click(action("Inglés", messages.decks.rename));
    type(messages.decks.name, "English");
    confirm(messages.common.save);
    await closed();
    expect(api.changes()).toEqual([
      {
        method: "PATCH",
        path: `/api/v1/decks/${uuid(4)}`,
        ifMatch: '"1"',
        body: { name: "English" },
      },
    ]);
  });

  it("wp110_ac3_moving_offers_no_deck_below_itself", async () => {
    await open();
    fireEvent.click(action("Japonés", messages.decks.move));
    const options = inDialog()
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options).toEqual([messages.decks.firstLevel, "Inglés"]);
    type(messages.decks.destination, uuid(4));
    confirm(messages.decks.move);
    await closed();
    expect(api.changes()[0]?.body).toEqual({ parent_id: uuid(4) });
  });

  it("wp110_ac3_moving_to_the_first_level_sends_null", async () => {
    await open();
    fireEvent.click(action("Kanji", messages.decks.move));
    type(messages.decks.destination, "");
    confirm(messages.decks.move);
    await closed();
    expect(api.changes()[0]?.body).toEqual({ parent_id: null });
  });

  it.each([messages.decks.rename, messages.decks.move])(
    "wp110_ac3_nothing_changed_sends_nothing %s",
    async (label) => {
      await open();
      fireEvent.click(action("Kanji", label));
      confirm(label === messages.decks.move ? label : messages.common.save);
      await closed();
      expect(api.changes()).toEqual([]);
    },
  );

  it("wp110_ac3_deleting_says_first_what_is_lost", async () => {
    await open();
    fireEvent.click(action("Japonés", messages.common.delete));
    expect(inDialog().getByText("Se borrará el mazo «Japonés».")).toBeDefined();
    expect(
      inDialog()
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Japonés::Kanji", "Japonés::Vocabulario"]);
    expect(inDialog().getByText(messages.decks.deleteCards)).toBeDefined();
    expect(api.changes()).toEqual([]);
    confirm(messages.common.delete);
    await closed();
    expect(state.decks.map(({ name }) => name)).toEqual(["Inglés"]);
    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "Japonés" })).toBeNull(),
    );
  });

  it("wp110_ac7_escape_closes_the_dialog_without_a_change", async () => {
    await open();
    fireEvent.click(action("Inglés", messages.decks.rename));
    (dialog() as HTMLDialogElement).close();
    await closed();
    expect(api.changes()).toEqual([]);
  });

  it("wp110_ac3_cancelling_a_deletion_deletes_nothing", async () => {
    await open();
    fireEvent.click(action("Inglés", messages.common.delete));
    expect(inDialog().getByText(messages.decks.deleteNoSubdecks)).toBeDefined();
    confirm(messages.common.cancel);
    await closed();
    expect(api.changes()).toEqual([]);
  });
});

describe("WP-110 AC6 errors of a deck change", () => {
  it("wp110_ac6_a_412_reads_again_shows_the_change_and_lets_it_be_repeated", async () => {
    await open();
    fireEvent.click(action("Inglés", messages.decks.rename));
    type(messages.decks.name, "English");
    Object.assign(state.decks[3] ?? {}, { name: "Anglais", version: 2 });
    confirm(messages.common.save);
    await inDialog().findByText(messages.decks.changedElsewhere);
    const notice = inDialog().getByRole("status");
    expect(notice.textContent).toContain(
      "Nombre: antes «Inglés», ahora «Anglais».",
    );
    expect(api.sent.map(({ path }) => path)).toContain(
      `/api/v1/decks/${uuid(4)}`,
    );
    expect(
      inDialog().getByLabelText<HTMLInputElement>(messages.decks.name).value,
    ).toBe("English");
    confirm(messages.common.save);
    await closed();
    expect(api.changes().at(-1)).toMatchObject({
      ifMatch: '"2"',
      body: { name: "English" },
    });
    expect(state.decks[3]?.name).toBe("English");
  });

  it("wp110_ac6_a_412_says_where_the_deck_was_moved", async () => {
    await open();
    fireEvent.click(action("Kanji", messages.decks.rename));
    type(messages.decks.name, "漢字");
    Object.assign(state.decks[2] ?? {}, { parent_id: uuid(4), version: 2 });
    confirm(messages.common.save);
    await inDialog().findByText(messages.decks.changedElsewhere);
    const notice = inDialog().getByRole("status");
    expect(notice.textContent).toContain(
      "Dentro de: antes «Japonés», ahora «Inglés».",
    );
  });

  it("wp110_ac6_a_412_of_a_deleted_deck_says_it_is_gone", async () => {
    await open();
    fireEvent.click(action("Inglés", messages.decks.rename));
    type(messages.decks.name, "English");
    Object.assign(state.decks[3] ?? {}, { version: 2 });
    const working = globalThis.fetch;
    vi.stubGlobal("fetch", async (request: Request) => {
      const answered = await working(request);
      if (answered.status === 412) {
        state.decks.pop();
      }
      return answered;
    });
    confirm(messages.common.save);
    expect(
      await inDialog().findByText(messages.problems.deck_not_found),
    ).toBeDefined();
    expect(refresh).toHaveBeenCalled();
  });

  it("wp110_ac6_a_taken_name_is_shown_next_to_the_name", async () => {
    await open();
    fireEvent.click(action("Inglés", messages.decks.rename));
    type(messages.decks.name, "japonés");
    confirm(messages.common.save);
    const input = inDialog().getByLabelText(messages.decks.name);
    await waitFor(() =>
      expect(input.getAttribute("aria-invalid")).toBe("true"),
    );
    expect(description(input)).toContain(messages.problems.deck_name_taken);
  });

  it("wp110_ac6_a_422_on_the_name_is_shown_in_spanish_next_to_it", async () => {
    await open();
    fireEvent.click(
      screen.getByRole("button", { name: messages.decks.create }),
    );
    type(messages.decks.name, "  ");
    confirm(messages.decks.createSubmit);
    await waitFor(() =>
      expect(
        description(inDialog().getByLabelText(messages.decks.name)),
      ).toContain(messages.decks.invalidName),
    );
    expect(screen.queryByText("Input is not valid")).toBeNull();
  });

  it("wp110_ac6_a_deck_with_cards_cannot_be_deleted_and_says_why", async () => {
    await open({ withCards: [uuid(3)] });
    fireEvent.click(action("Japonés", messages.common.delete));
    confirm(messages.common.delete);
    const alert = await inDialog().findByRole("alert");
    await waitFor(() =>
      expect(alert.textContent).toBe(messages.problems.deck_not_empty),
    );
  });

  it("wp110_ac6_a_network_error_keeps_the_form", async () => {
    await open();
    fireEvent.click(action("Inglés", messages.decks.rename));
    type(messages.decks.name, "English");
    api.control.isOffline = true;
    confirm(messages.common.save);
    expect(
      await inDialog().findByText(messages.problems.offline),
    ).toBeDefined();
    api.control.isOffline = false;
    confirm(messages.common.save);
    await closed();
    expect(state.decks[3]?.name).toBe("English");
  });

  it.each([messages.decks.rename, messages.common.delete])(
    "wp110_ac7_a_late_answer_does_not_touch_a_later_dialog %s",
    async (label) => {
      await open();
      const isDelete = label === messages.common.delete;
      fireEvent.click(action("Kanji", label));
      if (!isDelete) {
        type(messages.decks.name, "漢字");
      }
      const held = holdNext(isDelete ? "DELETE" : "PATCH");
      confirm(isDelete ? label : messages.common.save);
      confirm(messages.common.cancel);
      fireEvent.click(action("Inglés", messages.decks.rename));
      type(messages.decks.name, "Sin guardar");
      await held.release();
      expect(
        inDialog().getByLabelText<HTMLInputElement>(messages.decks.name).value,
      ).toBe("Sin guardar");
      expect(document.activeElement).not.toBe(
        screen.getByRole("heading", {
          name: messages.decks.heading,
          hidden: true,
        }),
      );
      expect(refresh).toHaveBeenCalled();
    },
  );

  it("wp110_ac7_a_dialog_opened_before_the_last_close_event_stays_open", async () => {
    await open();
    const create = screen.getByRole("button", { name: messages.decks.create });
    fireEvent.click(create);
    const lateClose = pressEscapeBeforeItsEvent(dialog());
    fireEvent.click(create);
    lateClose();
    expect(inDialog().getByLabelText(messages.decks.name)).toBeDefined();
  });

  it("wp110_ac7_a_401_of_a_change_leads_to_the_login", async () => {
    await open();
    fireEvent.click(action("Inglés", messages.decks.rename));
    type(messages.decks.name, "English");
    state.isExpired = true;
    confirm(messages.common.save);
    await waitFor(() => expect(replacePage).toHaveBeenCalledWith("/login"));
  });
});
