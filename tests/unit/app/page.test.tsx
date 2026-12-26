import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { messages } from "@/messages/es";

const connection = vi.fn(async () => undefined);
vi.mock("next/server", () => ({ connection }));

const redirect = vi.fn((path: string): never => {
  throw new Error(`redirect:${path}`);
});
vi.mock("next/navigation", () => ({
  redirect,
  usePathname: () => "/decks",
}));

vi.mock("@/lib/auth", () => ({
  currentUser: async () => ({ id: "1", username: "ana" }),
  logOut: async () => "done",
}));

const { default: HomePage } = await import("@/app/page");
const { default: AppLayout } = await import("@/app/(app)/layout");
const { default: NotFound } = await import("@/app/not-found");
const { default: RootLayout, metadata } = await import("@/app/layout");

describe("WP-110 AC2 the home page leads to the decks", () => {
  it("wp110_ac2_home_redirects_to_decks", () => {
    expect(() => HomePage()).toThrow("redirect:/decks");
  });
});

describe("WP-110 AC7 every screen with a session shares one frame", () => {
  async function renderFrame() {
    render(await AppLayout({ children: <h1>contenido</h1> }));
  }

  it("wp110_ac7_navigation_names_both_screens_and_marks_the_current_one", async () => {
    await renderFrame();
    expect(
      screen.getByRole("navigation", { name: messages.nav.label }),
    ).toBeDefined();
    const decks = screen.getByRole("link", { name: messages.nav.decks });
    const presets = screen.getByRole("link", { name: messages.nav.presets });
    expect(decks.getAttribute("href")).toBe("/decks");
    expect(decks.getAttribute("aria-current")).toBe("page");
    expect(presets.getAttribute("href")).toBe("/settings/presets");
    expect(presets.hasAttribute("aria-current")).toBe(false);
  });

  it("ac6_the_frame_offers_to_log_out_through_the_button", async () => {
    await renderFrame();
    expect(screen.getByText("Has entrado como ana.")).toBeDefined();
    const button = screen.getByRole("button", {
      name: messages.session.signOut,
    });
    expect(button.dataset.slot).toBe("button");
  });

  it("ac6_not_found_page_has_spanish_copy_and_a_way_home", () => {
    render(<NotFound />);
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: messages.notFound.heading,
      }),
    ).toBeDefined();
    expect(
      screen
        .getByRole("link", { name: messages.notFound.home })
        .getAttribute("href"),
    ).toBe("/");
  });
});

describe("AC9 root layout renders per request so Next can apply the nonce", () => {
  it("ac9_layout_waits_for_a_request_and_sets_spanish_language", async () => {
    connection.mockClear();
    const element = await RootLayout({ children: <p>contenido</p> });
    expect(connection).toHaveBeenCalledOnce();
    expect(element.type).toBe("html");
    expect(element.props).toMatchObject({ lang: "es" });
  });

  it("ac9_layout_metadata_comes_from_the_catalogue", () => {
    expect(metadata).toEqual({
      title: messages.app.title,
      description: messages.app.description,
    });
  });
});
