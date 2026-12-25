import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { messages } from "@/messages/es";

const connection = vi.fn(async () => undefined);
vi.mock("next/server", () => ({ connection }));

vi.mock("@/lib/auth", () => ({
  currentUsername: async () => "ana",
  logOut: async () => "done",
}));

const { default: HomePage } = await import("@/app/page");
const { default: NotFound } = await import("@/app/not-found");
const { default: RootLayout, metadata } = await import("@/app/layout");

describe("AC6 home page uses the shadcn/ui Button and the Spanish catalogue", () => {
  it("ac6_home_page_shows_spanish_copy_from_the_catalogue", async () => {
    render(await HomePage());
    expect(
      screen.getByRole("heading", { level: 1, name: messages.home.heading }),
    ).toBeDefined();
    expect(screen.getByText(messages.home.lead)).toBeDefined();
    expect(screen.getByText("Has entrado como ana.")).toBeDefined();
  });

  it("ac6_home_page_offers_to_log_out_through_the_button", async () => {
    render(await HomePage());
    const button = screen.getByRole("button", { name: messages.home.signOut });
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
