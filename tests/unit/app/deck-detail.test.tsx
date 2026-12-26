import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import DeckPage, { metadata } from "@/app/(app)/decks/[id]/page";
import { messages } from "@/messages/es";

import { sampleState, uuid } from "../../support/fake-api";
import { description } from "../../support/described";
import { stubApi } from "../../support/stub-api";

const notFound = vi.hoisted(() =>
  vi.fn((): never => {
    throw new Error("not found");
  }),
);
vi.mock("next/navigation", () => ({ notFound, redirect: vi.fn() }));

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
