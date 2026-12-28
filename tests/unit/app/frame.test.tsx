import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import AppLayout from "@/app/(app)/layout";
import { PageUser } from "@/app/(app)/page-user";
import { isPageUser, setPageUser } from "@/lib/api/page-user";
import { messages } from "@/messages/es";

import { sampleState } from "../../support/fake-api";
import { stubApi } from "../../support/stub-api";

const replacePage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/navigation", () => ({ replacePage }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/notes/new",
  redirect: vi.fn(),
}));

const session = (id: string) => ({ user: { id } });

beforeEach(() => {
  replacePage.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WP-111 AC9 the frame of the pages", () => {
  it("wp111_ac9_the_frame_passes_the_id_of_its_user", async () => {
    stubApi({ ...sampleState(), user: { id: "berta-id", username: "berta" } });
    setPageUser(undefined);
    render(await AppLayout({ children: null }));
    expect(isPageUser(session("berta-id"))).toBe(true);
    expect(isPageUser(session("berta"))).toBe(false);
    expect(
      screen
        .getByRole("link", { name: messages.nav.notes })
        .getAttribute("aria-current"),
    ).toBe("page");
  });

  it("wp111_ac9_a_frame_that_comes_back_with_another_user_leaves", () => {
    const view = render(<PageUser id="ana" />);
    view.rerender(<PageUser id="ana" />);
    expect(replacePage).not.toHaveBeenCalled();
    view.rerender(<PageUser id="berta" />);
    expect(replacePage).toHaveBeenCalledWith("/login");
    expect(isPageUser(session("berta"))).toBe(false);
  });
});
