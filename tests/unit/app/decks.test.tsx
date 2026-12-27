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
  deck,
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
    void DecksPage().then(
      (page) => shown.container.isConnected && shown.rerender(page),
      () => {},
    );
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
      await inDialog().findByText("El mazo «Inglés» ya no existe."),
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

const heading = () =>
  screen.getByRole("heading", { name: messages.decks.heading });
const focused = (element: () => Element) =>
  waitFor(() => expect(document.activeElement).toBe(element()));
const newDeck = () =>
  screen.getByRole("button", { name: messages.decks.create });
const label = (element: Element) => element.textContent;

describe("WP-110 AC7 focus returns after a dialog", () => {
  it.each([
    messages.decks.addSubdeck,
    messages.decks.rename,
    messages.decks.move,
    messages.common.delete,
  ])("wp110_ac7_cancel_returns_to_the_button %s", async (name) => {
    await open();
    const opener = action("Kanji", name);
    fireEvent.click(opener);
    confirm(messages.common.cancel);
    await focused(() => opener);
  });

  it("wp110_ac7_escape_returns_to_the_button", async () => {
    await open();
    fireEvent.click(newDeck());
    (dialog() as HTMLDialogElement).close();
    await focused(newDeck);
  });

  it("wp110_ac7_a_saved_rename_returns_to_the_button", async () => {
    await open();
    const opener = action("Kanji", messages.decks.rename);
    fireEvent.click(opener);
    type(messages.decks.name, "漢字");
    confirm(messages.common.save);
    await closed();
    await focused(() => opener);
    expect(opener.isConnected).toBe(true);
  });

  it("wp110_ac7_a_new_deck_returns_to_the_button", async () => {
    await open();
    fireEvent.click(newDeck());
    type(messages.decks.name, "Alemán");
    confirm(messages.decks.createSubmit);
    await closed();
    await focused(newDeck);
  });

  it("wp110_ac7_after_a_move_the_deck_itself_takes_the_focus", async () => {
    await open();
    fireEvent.click(action("Kanji", messages.decks.move));
    type(messages.decks.destination, uuid(4));
    confirm(messages.decks.move);
    await closed();
    await focused(() => screen.getByRole("link", { name: "Kanji" }));
  });

  it("wp110_ac7_after_a_deletion_the_heading_takes_the_focus", async () => {
    await open();
    fireEvent.click(action("Kanji", messages.common.delete));
    confirm(messages.common.delete);
    await closed();
    await focused(heading);
    expect(screen.queryByRole("link", { name: "Kanji" })).toBeNull();
  });

  it("wp110_ac7_cancel_of_a_deck_that_is_gone_goes_to_the_heading", async () => {
    await open();
    fireEvent.click(action("Inglés", messages.common.delete));
    state.decks.pop();
    confirm(messages.common.delete);
    await inDialog().findByText("El mazo «Inglés» ya no existe.");
    await waitFor(() =>
      expect(
        screen.queryByRole("link", { name: "Inglés", hidden: true }),
      ).toBeNull(),
    );
    confirm(messages.common.cancel);
    await focused(heading);
  });
});

describe("WP-110 AC6 changes one after another", () => {
  it("wp110_ac6_the_next_change_uses_the_new_version_before_the_refresh", async () => {
    await open();
    refresh.mockReset();
    fireEvent.click(action("Inglés", messages.decks.rename));
    type(messages.decks.name, "English");
    confirm(messages.common.save);
    await closed();
    fireEvent.click(action("English", messages.decks.move));
    type(messages.decks.destination, uuid(1));
    confirm(messages.decks.move);
    await closed();
    expect(api.changes().map(({ ifMatch }) => ifMatch)).toEqual(['"1"', '"2"']);
    expect(state.decks[3]).toMatchObject({ parent_id: uuid(1), version: 3 });
  });

  it.each([true, false])(
    "wp110_ac6_a_destination_deleted_meanwhile_is_named (refreshed %s)",
    async (isRefreshed) => {
      await open();
      if (!isRefreshed) {
        refresh.mockReset();
      }
      fireEvent.click(action("Kanji", messages.decks.move));
      type(messages.decks.destination, uuid(4));
      state.decks.pop();
      confirm(messages.decks.move);
      await inDialog().findByText("El mazo «Inglés» ya no existe.");
      const select = inDialog().getByLabelText<HTMLSelectElement>(
        messages.decks.destination,
      );
      await waitFor(() => expect(select.value).toBe(uuid(1)));
      expect(
        within(select).queryByRole("option", { name: "Inglés" }),
      ).toBeNull();
      confirm(messages.decks.move);
      await closed();
      expect(api.changes()).toHaveLength(1);
    },
  );

  it("wp110_ac6_a_moved_deck_that_is_gone_is_named", async () => {
    await open();
    fireEvent.click(action("Kanji", messages.decks.move));
    type(messages.decks.destination, uuid(4));
    state.decks.splice(2, 1);
    confirm(messages.decks.move);
    expect(
      await inDialog().findByText("El mazo «Kanji» ya no existe."),
    ).toBeDefined();
  });

  it("wp110_ac6_a_parent_deleted_meanwhile_is_named_for_a_new_subdeck", async () => {
    await open();
    fireEvent.click(action("Inglés", messages.decks.addSubdeck));
    type(messages.decks.name, "Verbos");
    state.decks.pop();
    confirm(messages.decks.createSubmit);
    expect(
      await inDialog().findByText("El mazo «Inglés» ya no existe."),
    ).toBeDefined();
  });

  it("wp110_ac6_a_412_names_a_parent_that_was_not_in_the_list", async () => {
    await open();
    fireEvent.click(action("Kanji", messages.decks.rename));
    type(messages.decks.name, "漢字");
    state.decks.push(deck(50, "Nuevo", { parent_id: uuid(4) }));
    Object.assign(state.decks[2] ?? {}, { parent_id: uuid(50), version: 2 });
    confirm(messages.common.save);
    await inDialog().findByText(
      "Dentro de: antes «Japonés», ahora «Inglés::Nuevo».",
    );
  });

  it("wp110_ac6_a_412_without_the_list_still_says_it_was_moved", async () => {
    await open();
    fireEvent.click(action("Kanji", messages.decks.rename));
    type(messages.decks.name, "漢字");
    state.decks.push(deck(50, "Nuevo"));
    Object.assign(state.decks[2] ?? {}, { parent_id: uuid(50), version: 2 });
    const working = globalThis.fetch;
    vi.stubGlobal("fetch", async (request: Request) =>
      new URL(request.url).pathname === "/api/v1/decks"
        ? Promise.reject(new TypeError("off"))
        : working(request),
    );
    confirm(messages.common.save);
    await inDialog().findByText(
      "Dentro de: antes «Japonés», ahora «otro mazo».",
    );
  });
});

describe("WP-110 AC3 the guards of a deck dialog", () => {
  it.each([
    [messages.decks.addSubdeck, messages.decks.createSubmit, "POST"],
    [messages.decks.rename, messages.common.save, "PATCH"],
    [messages.common.delete, messages.common.delete, "DELETE"],
  ])(
    "wp110_ac3_a_second_press_sends_nothing_more %s",
    async (name, submit, method) => {
      await open();
      fireEvent.click(action("Kanji", name));
      if (method !== "DELETE") {
        type(messages.decks.name, "Otro");
      }
      const held = holdNext(method);
      const form = dialog().querySelector("form") as HTMLFormElement;
      expect(inDialog().getByRole("button", { name: submit })).toBeDefined();
      fireEvent.submit(form);
      fireEvent.submit(form);
      await held.release();
      expect(api.changes()).toHaveLength(1);
    },
  );

  it.each([
    [messages.decks.addSubdeck, messages.decks.createSubmit],
    [messages.common.delete, messages.common.delete],
  ])(
    "wp110_ac6_after_a_failure_it_can_be_sent_again %s",
    async (name, submit) => {
      await open();
      fireEvent.click(action("Inglés", name));
      if (name !== messages.common.delete) {
        type(messages.decks.name, "Verbos");
      }
      api.control.isOffline = true;
      confirm(submit);
      await inDialog().findByText(messages.problems.offline);
      const button = inDialog().getByRole("button", { name: submit });
      expect(button.getAttribute("aria-disabled")).toBe("false");
      api.control.isOffline = false;
      const held = holdNext(
        name === messages.common.delete ? "DELETE" : "POST",
      );
      confirm(submit);
      expect(screen.queryByText(messages.problems.offline)).toBeNull();
      await held.release();
      await closed();
    },
  );

  it("wp110_ac6_a_412_refreshes_the_tree_and_the_notice_leaves_on_success", async () => {
    await open();
    fireEvent.click(action("Inglés", messages.decks.rename));
    type(messages.decks.name, "English");
    Object.assign(state.decks[3] ?? {}, { name: "Anglais", version: 2 });
    confirm(messages.common.save);
    await inDialog().findByText(messages.decks.changedElsewhere);
    expect(refresh).toHaveBeenCalled();
    expect(
      await screen.findByRole("link", { name: "Anglais", hidden: true }),
    ).toBeDefined();
  });

  it("wp110_ac3_destinations_are_sorted_by_full_name", async () => {
    await open({
      decks: [
        deck(1, "b"),
        deck(2, "Á", { parent_id: uuid(1) }),
        deck(3, "a"),
        deck(4, "x"),
      ],
    });
    fireEvent.click(action("x", messages.decks.move));
    expect(inDialog().getAllByRole("option").map(label)).toEqual([
      messages.decks.firstLevel,
      "a",
      "b",
      "b::Á",
    ]);
  });
});

const link = (name: string) => screen.queryByRole("link", { name });

async function deleteDeckNamed(name: string) {
  fireEvent.click(action(name, messages.common.delete));
  confirm(messages.common.delete);
  await closed();
}

describe("WP-110 AC3 what the tree shows after a change", () => {
  it("wp110_ac3_a_subdeck_moved_away_by_another_tab_stays_visible", async () => {
    await open();
    Object.assign(state.decks[2] ?? {}, { parent_id: uuid(4), version: 2 });
    await deleteDeckNamed("Japonés");
    await waitFor(() => expect(link("Kanji")).not.toBeNull());
    expect(link("Japonés")).toBeNull();
    expect(link("Vocabulario")).toBeNull();
  });

  it("wp110_ac3_a_deleted_deck_and_its_subdecks_leave_before_the_refresh", async () => {
    await open();
    refresh.mockReset();
    await deleteDeckNamed("Japonés");
    for (const name of ["Japonés", "Kanji", "Vocabulario"]) {
      expect(link(name)).toBeNull();
    }
    expect(link("Inglés")).not.toBeNull();
  });

  it("wp110_ac6_a_newer_list_wins_over_what_this_tab_saved", async () => {
    await open();
    fireEvent.click(action("Inglés", messages.decks.rename));
    type(messages.decks.name, "English");
    confirm(messages.common.save);
    await closed();
    await screen.findByRole("link", { name: "English" });
    Object.assign(state.decks[3] ?? {}, { name: "Anglais", version: 3 });
    refresh();
    expect(await screen.findByRole("link", { name: "Anglais" })).toBeDefined();
  });

  it("wp110_ac7_a_later_refresh_does_not_take_the_focus", async () => {
    await open();
    await deleteDeckNamed("Kanji");
    await focused(heading);
    const elsewhere = screen.getByRole("link", { name: "Inglés" });
    elsewhere.focus();
    state.decks.push(deck(60, "Nuevo"));
    refresh();
    await screen.findByRole("link", { name: "Nuevo" });
    expect(document.activeElement).toBe(elsewhere);
  });

  it("wp110_ac7_a_button_removed_after_closing_leaves_the_focus_on_the_heading", async () => {
    await open();
    const opener = action("Inglés", messages.decks.rename);
    fireEvent.click(opener);
    confirm(messages.common.cancel);
    await focused(() => opener);
    state.decks.pop();
    refresh();
    await waitFor(() => expect(link("Inglés")).toBeNull());
    await focused(heading);
  });
});

describe("WP-110 AC6 a gone destination is named only while it applies", () => {
  it("wp110_ac6_the_next_failure_names_the_deck_it_is_about", async () => {
    await open();
    fireEvent.click(action("Kanji", messages.decks.move));
    type(messages.decks.destination, uuid(4));
    state.decks.pop();
    confirm(messages.decks.move);
    await inDialog().findByText("El mazo «Inglés» ya no existe.");
    state.decks.splice(2, 1);
    type(messages.decks.destination, "");
    confirm(messages.decks.move);
    expect(
      await inDialog().findByText("El mazo «Kanji» ya no existe."),
    ).toBeDefined();
  });
});

describe("WP-111 AC9 the ids of deleted decks", () => {
  it("wp111_ac9_are_forgotten_once_they_leave_the_list", async () => {
    await open();
    const [gone] = state.decks.filter(({ name }) => name === "Inglés");
    fireEvent.click(action("Inglés", messages.common.delete));
    confirm(messages.common.delete);
    await closed();
    await waitFor(() =>
      expect(screen.queryByRole("group", { name: "Inglés" })).toBeNull(),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    view.rerender(await DecksPage());
    state.decks.push(gone!);
    view.rerender(await DecksPage());
    expect(screen.getByRole("group", { name: "Inglés" })).toBeDefined();
  });
});
