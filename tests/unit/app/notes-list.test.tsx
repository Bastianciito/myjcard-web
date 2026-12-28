import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import NotesPage, { metadata } from "@/app/(app)/notes/page";
import { messages } from "@/messages/es";

import { emptyState, type FakeState } from "../../support/fake-api";
import { noteId } from "../../support/fake-notes";
import { notesState } from "../../support/note-pages";
import { stubApi } from "../../support/stub-api";

const incoming = new Headers();
vi.mock("next/headers", () => ({ headers: async () => incoming }));

const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/lib/navigation", () => ({ replacePage: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  redirect: vi.fn(),
}));

let api: ReturnType<typeof stubApi>;

async function open(
  params: Record<string, string | string[]> = {},
  state: FakeState = notesState(),
) {
  api = stubApi(state);
  render(await NotesPage({ searchParams: Promise.resolve(params) }));
}

const search = () =>
  screen.getByLabelText<HTMLInputElement>(messages.notes.searchLabel);
const items = () =>
  within(screen.getByRole("list", { name: messages.notes.heading }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);
const link = (name: string) => screen.queryByRole("link", { name });

afterEach(() => {
  incoming.delete("sec-fetch-site");
  vi.unstubAllGlobals();
});

describe("WP-111 AC2 the list of notes", () => {
  it("wp111_ac2_lists_each_note_with_its_text_type_and_tags", async () => {
    await open();
    expect(items()[0]).toContain("perro");
    expect(items()[0]).toContain("Básica + inversa");
    expect(items()[0]).toContain("n5");
    expect(link("perro")?.getAttribute("href")).toBe(`/notes/${noteId(1)}`);
    expect(link(messages.notes.create)?.getAttribute("href")).toBe(
      "/notes/new",
    );
    expect(metadata.title).toBe(messages.notes.title);
  });

  it("wp111_ac2_without_notes_it_says_how_to_start", async () => {
    await open({}, emptyState());
    expect(screen.getByText(messages.notes.empty)).toBeDefined();
  });

  it("wp111_ac2_a_search_is_sent_and_stays_in_its_box", async () => {
    await open({ q: "tag:n5" });
    expect(api.asked("/api/v1/notes")?.get("q")).toBe("tag:n5");
    expect(search().value).toBe("tag:n5");
    expect(search().name).toBe("q");
    expect(items()).toHaveLength(1);
    expect(link(messages.notes.clear)?.getAttribute("href")).toBe("/notes");
  });

  it("wp111_ac2_a_search_without_results_says_so", async () => {
    await open({ q: "gato" });
    expect(screen.getByText(messages.notes.noResults)).toBeDefined();
  });

  it("wp111_ac2_only_the_first_of_a_repeated_search_is_used", async () => {
    await open({ q: ["perro", "gato"] });
    expect(api.asked("/api/v1/notes")?.get("q")).toBe("perro");
  });

  it("wp111_ac2_the_next_page_keeps_the_search", async () => {
    await open({ q: "o" }, notesState({ pageSize: 1 }));
    expect(link(messages.notes.nextPage)?.getAttribute("href")).toBe(
      "/notes?q=o&cursor=1",
    );
    expect(link(messages.notes.firstPage)).toBeNull();
  });

  it("wp111_ac2_a_later_page_leads_back_to_the_first", async () => {
    await open({ q: "o", cursor: "1" }, notesState({ pageSize: 1 }));
    expect(api.asked("/api/v1/notes")?.get("cursor")).toBe("1");
    expect(link(messages.notes.firstPage)?.getAttribute("href")).toBe(
      "/notes?q=o",
    );
    expect(link(messages.notes.nextPage)).toBeNull();
  });

  it("wp111_ac2_a_badly_written_search_says_where", async () => {
    await open({ q: 'hola "mundo' });
    expect(screen.getByRole("alert").textContent).toBe(
      messages.notes.invalidSearch(6),
    );
    expect(search().value).toBe('hola "mundo');
    expect(search().getAttribute("aria-invalid")).toBe("true");
  });

  it.each([
    ["long", "a".repeat(501), messages.notes.longSearch],
    [
      "crowded",
      Array.from({ length: 21 }, (_, index) => `c${index}`).join(" "),
      messages.notes.crowdedSearch,
    ],
  ])("wp111_ac2_a_search_past_its_limit_says_so %s", async (_, q, text) => {
    await open({ q });
    expect(screen.getByRole("alert").textContent).toBe(text);
    expect(search().getAttribute("aria-invalid")).toBe("true");
  });

  it.each([
    ["search_too_slow", messages.notes.slowSearch],
    ["conflict", messages.notes.busySearch],
  ] as const)(
    "wp111_ac2_a_refused_search_has_its_text %s",
    async (code, text) => {
      await open({ q: "a" }, notesState({ searchRefusal: code }));
      expect(screen.getByRole("alert").textContent).toBe(text);
      expect(
        screen.getByRole("button", { name: messages.common.retry }),
      ).toBeDefined();
    },
  );

  it("wp111_ac2_an_old_cursor_leads_to_the_first_page", async () => {
    await open({ cursor: "nope" });
    expect(screen.getByRole("alert").textContent).toBe(
      messages.notes.staleCursor,
    );
    expect(link(messages.notes.firstPage)).not.toBeNull();
  });

  it("wp111_ac2_a_failed_read_can_be_tried_again", async () => {
    stubApi(notesState()).control.isOffline = true;
    render(await NotesPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("alert").textContent).toContain(
      messages.notes.failed,
    );
    screen.getByRole("button", { name: messages.common.retry }).click();
    expect(refresh).toHaveBeenCalled();
  });

  it("wp111_ac2_the_help_explains_the_search_syntax", async () => {
    await open();
    const help = screen.getByText(messages.notes.searchHelp.title).parentElement
      ?.textContent;
    for (const syntax of [
      "deck:",
      "tag:",
      "note:",
      "is:new",
      "is:due",
      "is:suspended",
      "has:image",
      "has:audio",
      "prop:lapses",
      "-tag:",
    ]) {
      expect(help).toContain(syntax);
    }
  });
});

describe("WP-114 search navigation", () => {
  it.each(["same-site", "cross-site"])(
    "wp114_%s_waits_for_submission",
    async (site) => {
      incoming.set("Sec-Fetch-Site", site);
      await open({ q: ["tag:n5", "other"], cursor: "old" });
      expect(search().value).toBe("tag:n5");
      expect(api.sent).toEqual([]);
      expect(screen.getByText(messages.notes.pendingSearch)).toBeDefined();
    },
  );
  it.each(["same-origin", "none"])("wp114_%s_runs_the_search", async (site) => {
    incoming.set("Sec-Fetch-Site", site);
    await open({ q: "tag:n5" });
    expect(items()).toHaveLength(1);
    expect(api.asked("/api/v1/notes")?.get("q")).toBe("tag:n5");
  });
});
