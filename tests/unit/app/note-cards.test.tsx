import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import NotePage from "@/app/(app)/notes/[id]/page";
import { messages } from "@/messages/es";

import { uuid, type FakeState } from "../../support/fake-api";
import { noteId } from "../../support/fake-notes";
import {
  box,
  closed,
  confirm,
  inDialog,
  notesState,
  shows,
  type,
} from "../../support/note-pages";
import { stubApi } from "../../support/stub-api";

vi.mock("@/lib/navigation", () => ({ replacePage: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

const { cards: texts } = messages.note;

let api: ReturnType<typeof stubApi>;
let state: FakeState;

async function open(prepare: (state: FakeState) => void = () => {}) {
  state = notesState();
  prepare(state);
  api = stubApi(state);
  render(await NotePage({ params: Promise.resolve({ id: noteId(1) }) }));
}

const stored = () => state.notes[0]!.cards[0]!;
const row = (name = "Directa") => screen.getByRole("group", { name });
const press = (label: string, name = "Directa") =>
  fireEvent.click(
    within(row(name)).getByRole("button", {
      name: texts.actionOf(label, name),
    }),
  );
const says = (text: string, name = "Directa") =>
  waitFor(() => expect(row(name).textContent).toContain(text));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WP-111 AC4 the cards of a note", () => {
  it("wp111_ac4_lists_each_card_with_its_deck_and_state", async () => {
    await open((ready) => {
      Object.assign(ready.notes[0]!.cards[1]!, {
        state: "review",
        due: "2026-12-30T12:00:00Z",
        interval_days: 3,
        reps: 4,
        lapses: 1,
      });
    });
    expect(row().textContent).toContain("Japonés::Vocabulario");
    expect(row().textContent).toContain(texts.states.new);
    const second = row("Inversa").textContent;
    expect(second).toContain(texts.states.review);
    expect(second).toContain("3 días");
    expect(second).toContain("30 dic 2026");
  });

  it.each([
    [texts.suspend, { suspended: true }, texts.suspended, texts.unsuspend],
    [texts.bury, { buried: true }, texts.buried, texts.unbury],
  ])(
    "wp111_ac4_a_card_can_be_put_away_and_back %s",
    async (label, body, badge, back) => {
      await open();
      press(label);
      await says(badge);
      expect(api.changes()[0]).toMatchObject({
        method: "PATCH",
        path: `/api/v1/cards/${stored().id}`,
        ifMatch: '"1"',
        body,
      });
      press(back);
      await waitFor(() => expect(row().textContent).not.toContain(badge));
      expect(api.changes()[1]?.ifMatch).toBe('"2"');
    },
  );

  it("wp111_ac4_a_burial_of_a_past_day_is_over", async () => {
    await open((ready) => {
      ready.notes[0]!.cards[0]!.buried_until = "2020-01-01";
    });
    expect(row().textContent).not.toContain(texts.buried);
  });

  it("wp111_ac4_a_card_can_be_moved_to_another_deck", async () => {
    await open();
    press(texts.move);
    fireEvent.change(inDialog().getByLabelText(texts.destination), {
      target: { value: uuid(4) },
    });
    confirm(texts.move);
    await closed();
    expect(api.changes()[0]?.body).toEqual({ deck_id: uuid(4) });
    await says("Inglés");
  });

  it("wp111_ac4_resetting_says_what_is_lost_first", async () => {
    await open((ready) => {
      Object.assign(ready.notes[0]!.cards[0]!, { state: "review", reps: 9 });
    });
    press(texts.reset);
    expect(inDialog().getByText(texts.resetWarning)).toBeDefined();
    confirm(messages.common.cancel);
    await closed();
    expect(api.changes()).toEqual([]);
    press(texts.reset);
    confirm(texts.reset);
    await closed();
    expect(api.changes()[0]?.body).toEqual({ reset: true });
    await says(texts.states.new);
  });

  it("wp111_ac6_a_412_on_a_card_shows_it_again_before_repeating", async () => {
    await open();
    type("Reverso", "mío");
    Object.assign(stored(), { suspended: true, deck_id: uuid(4), version: 2 });
    press(texts.bury);
    await shows(texts.changedElsewhere);
    expect(screen.getByText(texts.nowSuspended)).toBeDefined();
    expect(screen.getByText(texts.nowInDeck("Inglés"))).toBeDefined();
    await says(texts.suspended);
    expect(box("Reverso").value).toBe("mío");
    press(texts.bury);
    await says(texts.buried);
    expect(api.changes()[1]?.ifMatch).toBe('"2"');
  });

  it("wp111_ac4_a_card_deleted_elsewhere_leaves_the_list", async () => {
    await open();
    state.notes[0]!.cards.shift();
    press(texts.suspend);
    await shows(texts.gone);
    expect(screen.queryByRole("group", { name: "Directa" })).toBeNull();
  });

  it("wp111_ac4_a_failed_change_of_a_card_says_why", async () => {
    await open();
    api.control.isOffline = true;
    press(texts.suspend);
    await shows(messages.problems.offline);
  });
});
