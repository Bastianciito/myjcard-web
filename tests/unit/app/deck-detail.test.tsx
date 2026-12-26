import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import DeckPage, { metadata } from "@/app/(app)/decks/[id]/page";
import { messages } from "@/messages/es";

import {
  preset,
  sampleState,
  uuid,
  type FakeState,
} from "../../support/fake-api";
import { description } from "../../support/described";
import { holdNext, refuseNext } from "../../support/held";
import { stubApi } from "../../support/stub-api";

const notFound = vi.hoisted(() =>
  vi.fn((): never => {
    throw new Error("not found");
  }),
);
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  notFound,
  redirect: vi.fn(),
  useRouter: () => ({ refresh }),
}));

const page = (id: string) => DeckPage({ params: Promise.resolve({ id }) });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WP-110 AC4 the detail of a deck", () => {
  it("wp110_ac4_shows_path_counters_and_preset", async () => {
    const state = sampleState();
    Object.assign(state.decks[1] ?? {}, { preset_id: uuid(901) });
    stubApi(state);
    render(await page(uuid(2)));
    expect(
      screen.getByRole("heading", { level: 1, name: "Vocabulario" }),
    ).toBeDefined();
    const path = screen.getByRole("navigation", { name: messages.deck.path });
    expect(
      within(path)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([messages.decks.heading, "Japonés", "Vocabulario"]);
    expect(
      within(path).getByRole("link", { name: "Japonés" }).getAttribute("href"),
    ).toBe(`/decks/${uuid(1)}`);
    expect(screen.getByText("Nuevas").parentElement?.textContent).toBe(
      "Nuevas8",
    );
    expect(screen.getByRole("link", { name: "Intensivo" })).toBeDefined();
    expect(metadata.title).toBe(messages.deck.title);
  });

  it("wp110_ac4_the_study_button_is_disabled_and_says_so", async () => {
    stubApi(sampleState());
    render(await page(uuid(1)));
    const study = screen.getByRole<HTMLButtonElement>("button", {
      name: messages.deck.study,
    });
    expect(study.disabled).toBe(true);
    expect(description(study)).toBe(messages.deck.studyUnavailable);
  });

  it.each([uuid(77), "no-es-un-id", "..", "stats"])(
    "wp110_ac4_an_unknown_id_is_not_found_and_reaches_no_path %s",
    async (id) => {
      const api = stubApi(sampleState());
      await expect(page(id)).rejects.toThrow("not found");
      expect(api.sent.map(({ path }) => path).sort()).toEqual([
        "/api/v1/decks",
        "/api/v1/presets",
      ]);
    },
  );
});

describe("WP-110 AC4 the preset of a deck is chosen on its page", () => {
  const select = () =>
    screen.getByLabelText<HTMLSelectElement>(messages.deck.changePreset);
  const choose = (id: string) =>
    fireEvent.change(select(), { target: { value: id } });
  const save = () =>
    fireEvent.click(
      screen.getByRole("button", { name: messages.deck.savePreset }),
    );
  const linked = (name: string) => screen.findByRole("link", { name });

  async function open(changes: Partial<FakeState> = {}) {
    const state = {
      ...sampleState(),
      ...changes,
    };
    const api = stubApi(state);
    const view = render(await page(uuid(4)));
    refresh.mockReset();
    refresh.mockImplementation(() => {
      void page(uuid(4)).then(
        (next) => view.container.isConnected && view.rerender(next),
      );
    });
    return { state, api };
  }

  it("wp110_ac4_every_preset_of_all_pages_is_offered", async () => {
    await open({ pageSize: 1 });
    expect(
      within(select())
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Predeterminado", "Intensivo"]);
    expect(select().value).toBe(uuid(900));
  });

  it("wp110_ac4_the_change_is_sent_with_if_match_and_twice_in_a_row", async () => {
    const { state, api } = await open();
    choose(uuid(901));
    save();
    expect(await linked("Intensivo")).toBeDefined();
    expect(api.changes()).toEqual([
      {
        method: "PATCH",
        path: `/api/v1/decks/${uuid(4)}`,
        ifMatch: '"1"',
        body: { preset_id: uuid(901) },
      },
    ]);
    expect(screen.getByRole("status").textContent).toBe(
      messages.deck.presetSaved,
    );
    choose(uuid(900));
    save();
    await waitFor(() => expect(state.decks[3]?.preset_id).toBe(uuid(900)));
    expect(api.changes()[1]?.ifMatch).toBe('"2"');
  });

  it("wp110_ac4_the_same_preset_sends_nothing", async () => {
    const { api } = await open();
    save();
    expect(api.changes()).toEqual([]);
  });

  it("wp110_ac6_a_412_says_what_changed_keeps_the_choice_and_repeats", async () => {
    const extra = preset({ id: uuid(902), name: "Suave", is_default: false });
    const { state, api } = await open({
      presets: [...sampleState().presets, extra],
    });
    choose(uuid(901));
    Object.assign(state.decks[3] ?? {}, { preset_id: uuid(902), version: 2 });
    save();
    expect(
      await screen.findByText(
        "Preajuste: antes «Predeterminado», ahora «Suave».",
      ),
    ).toBeDefined();
    expect(select().value).toBe(uuid(901));
    save();
    await waitFor(() => expect(state.decks[3]?.preset_id).toBe(uuid(901)));
    expect(api.changes().at(-1)?.ifMatch).toBe('"2"');
  });

  it("wp110_ac6_a_preset_deleted_meanwhile_is_said_and_no_longer_offered", async () => {
    const { state } = await open();
    choose(uuid(901));
    state.presets.pop();
    refuseNext("PATCH", 404, "preset_not_found");
    save();
    expect(
      await screen.findByText(messages.problems.preset_not_found),
    ).toBeDefined();
    await waitFor(() =>
      expect(within(select()).getAllByRole("option")).toHaveLength(1),
    );
    expect(select().value).toBe(uuid(900));
  });
});

describe("WP-110 AC4 the guards of the preset of a deck", () => {
  const select = () =>
    screen.getByLabelText<HTMLSelectElement>(messages.deck.changePreset);

  it("wp110_ac4_a_second_press_sends_nothing_more_and_the_notice_leaves", async () => {
    const api = stubApi(sampleState());
    render(await page(uuid(4)));
    const form = select().closest("form") as HTMLFormElement;
    fireEvent.change(select(), { target: { value: uuid(901) } });
    const held = holdNext("PATCH");
    fireEvent.submit(form);
    fireEvent.submit(form);
    await held.release();
    expect(api.changes()).toHaveLength(1);
    expect(screen.getByText(messages.deck.presetSaved)).toBeDefined();
    fireEvent.change(select(), { target: { value: uuid(900) } });
    expect(screen.queryByText(messages.deck.presetSaved)).toBeNull();
  });
});
