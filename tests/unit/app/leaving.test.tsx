import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Link from "next/link";
import type { MouseEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import NewNotePage from "@/app/(app)/notes/new/page";
import { LogoutButton } from "@/app/logout-button";
import { replacePage } from "@/lib/navigation";
import { messages } from "@/messages/es";

import { box, click, notesState, shows, type } from "../../support/note-pages";
import { holdNext } from "../../support/held";
import { stubApi } from "../../support/stub-api";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push }),
  redirect: vi.fn(),
}));

let api: ReturnType<typeof stubApi>;
const ask = vi.fn<(text: string) => boolean>();
const go = vi.spyOn(window.history, "go").mockImplementation(() => {});

const followed = vi.fn((event: MouseEvent) => event.preventDefault());

async function open() {
  api = stubApi(notesState());
  render(
    <>
      {await NewNotePage()}
      <LogoutButton />
      <Link href="/decks" onClick={followed}>
        fuera
      </Link>
      <Link href="/decks" target="_blank" onClick={followed}>
        otra pestaña
      </Link>
    </>,
  );
}

function unload() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

const follow = (name = "fuera") =>
  fireEvent.click(screen.getByRole("link", { name }));

function goBack() {
  const reached = vi.fn();
  window.addEventListener("popstate", reached, { once: true });
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.removeEventListener("popstate", reached);
  return reached.mock.calls.length > 0;
}

beforeEach(() => {
  ask.mockReset();
  go.mockClear();
  followed.mockClear();
  vi.stubGlobal("confirm", ask);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WP-111 AC6 leaving with unsaved text asks first", () => {
  it("wp111_ac6_without_text_nothing_is_asked", async () => {
    await open();
    expect(unload()).toBe(false);
    follow();
    expect(goBack()).toBe(true);
    expect(ask).not.toHaveBeenCalled();
  });

  it("wp111_ac6_reloading_or_closing_is_stopped", async () => {
    await open();
    type("Anverso", "gato");
    expect(unload()).toBe(true);
    type("Anverso", "");
    expect(unload()).toBe(false);
  });

  it("wp111_ac6_a_link_asks_and_stays_on_no", async () => {
    await open();
    type("Anverso", "gato");
    ask.mockReturnValue(false);
    expect(follow()).toBe(false);
    expect(followed).not.toHaveBeenCalled();
    expect(ask).toHaveBeenCalledWith(messages.unsaved.confirm);
    expect(unload()).toBe(true);
    expect(box("Anverso").value).toBe("gato");
  });

  it("wp111_ac6_a_link_followed_on_yes_is_not_asked_twice", async () => {
    await open();
    type("Anverso", "gato");
    ask.mockReturnValue(true);
    follow();
    expect(followed).toHaveBeenCalledTimes(1);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(unload()).toBe(false);
  });

  it("wp111_ac6_a_link_to_another_tab_asks_nothing", async () => {
    await open();
    type("Anverso", "gato");
    follow("otra pestaña");
    expect(ask).not.toHaveBeenCalled();
  });

  it.each([
    ["back one step", 2, 1],
    ["back two steps", 1, 2],
    ["forward", 4, -1],
  ])(
    "wp111_ac6_going_elsewhere_in_history_returns_on_no %s",
    async (_, reached, steps) => {
      const entry = { index: 3 };
      vi.stubGlobal("navigation", { currentEntry: entry });
      await open();
      type("Anverso", "gato");
      ask.mockReturnValue(false);
      entry.index = reached;
      expect(goBack()).toBe(false);
      expect(go).toHaveBeenCalledWith(steps);
      expect(goBack()).toBe(false);
      expect(ask).toHaveBeenCalledTimes(1);
    },
  );

  it("wp111_ac6_without_the_navigation_api_no_puts_the_address_back", async () => {
    window.history.replaceState({ here: true }, "", "/notes/new");
    await open();
    type("Anverso", "gato");
    ask.mockReturnValue(false);
    window.history.replaceState({ there: true }, "", "/notes");
    expect(goBack()).toBe(false);
    expect(window.location.pathname).toBe("/notes/new");
    expect(window.history.state).toEqual({ here: true });
    expect(go).not.toHaveBeenCalled();
  });

  it("wp111_ac6_yes_on_back_releases_the_guard", async () => {
    await open();
    type("Anverso", "gato");
    ask.mockReturnValue(true);
    goBack();
    expect(unload()).toBe(false);
  });

  it.each([
    ["a link", () => follow()],
    ["back", () => goBack()],
  ])(
    "wp111_ac6_the_guard_returns_if_the_new_page_never_arrives after %s",
    async (_, leave) => {
      await open();
      type("Anverso", "gato");
      ask.mockReturnValue(true);
      leave();
      type("Anverso", "gato negro");
      expect(unload()).toBe(true);
    },
  );

  it.each([
    ["ctrl", { ctrlKey: true }],
    ["meta", { metaKey: true }],
    ["shift", { shiftKey: true }],
    ["alt", { altKey: true }],
    ["the middle button", { button: 1 }],
  ])("wp111_ac6_a_link_opened_with %s asks_nothing", async (_, how) => {
    await open();
    type("Anverso", "gato");
    fireEvent.click(screen.getByRole("link", { name: "fuera" }), how);
    expect(ask).not.toHaveBeenCalled();
    expect(unload()).toBe(true);
  });

  it("wp111_ac6_logging_out_releases_the_guard_while_it_is_sent", async () => {
    await open();
    type("Anverso", "gato");
    ask.mockReturnValue(true);
    holdNext("POST", "/auth/logout");
    click(messages.session.signOut);
    expect(unload()).toBe(false);
  });

  it("wp111_ac6_going_back_on_yes_reaches_the_router", async () => {
    await open();
    type("Anverso", "gato");
    ask.mockReturnValue(true);
    expect(goBack()).toBe(true);
    expect(go).not.toHaveBeenCalled();
  });

  it("wp111_ac6_logging_out_asks_before_anything_is_sent", async () => {
    await open();
    type("Anverso", "gato");
    ask.mockReturnValue(false);
    click(messages.session.signOut);
    expect(ask).toHaveBeenCalled();
    expect(api.changes()).toEqual([]);
  });

  it("wp111_ac6_a_failed_logout_keeps_guarding_the_text", async () => {
    await open();
    type("Anverso", "gato");
    ask.mockReturnValue(true);
    api.control.isOffline = true;
    click(messages.session.signOut);
    await shows(messages.session.signOutFailed);
    expect(unload()).toBe(true);
  });

  it("wp111_ac6_a_forced_way_to_the_login_is_never_held_back", async () => {
    await open();
    type("Anverso", "gato");
    const replace = vi.fn();
    vi.stubGlobal("location", { replace });
    replacePage("/login");
    expect(replace).toHaveBeenCalledWith("/login");
    vi.unstubAllGlobals();
    expect(unload()).toBe(false);
  });

  it("wp111_ac6_a_saved_note_is_not_guarded", async () => {
    await open();
    type("Anverso", "gato");
    click(messages.note.create);
    await shows(messages.note.created);
    await waitFor(() => expect(unload()).toBe(false));
    type(messages.note.tags, "n5");
    expect(unload()).toBe(true);
  });
});

describe("WP-111 AC6 the order of the listeners of Back", () => {
  it("wp111_ac6_the_guard_listens_before_the_router_does", async () => {
    vi.resetModules();
    const added = vi.spyOn(window, "addEventListener");
    await import("@/instrumentation-client");
    expect(added).toHaveBeenCalledWith("popstate", expect.any(Function), true);
    added.mockRestore();
  });
});
