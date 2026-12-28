import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PageUser } from "@/app/(app)/page-user";
import { isPageUser, setPageUser } from "@/lib/api/page-user";

vi.mock("@/lib/navigation", () => ({ replacePage: vi.fn() }));

const session = (id: unknown) => ({ user: { id } });

describe("WP-110 AC7 the page remembers its user", () => {
  it("wp110_ac7_it_keeps_the_user_it_was_opened_for", () => {
    setPageUser(undefined);
    const view = render(<PageUser id="ana" />);
    view.rerender(<PageUser id="berta" />);
    expect(isPageUser(session("ana"))).toBe(true);
    expect(isPageUser(session("berta"))).toBe(false);
  });

  it.each([undefined, null, {}, { user: null }, session(undefined)])(
    "wp110_ac7_an_answer_without_a_user_is_nobody %j",
    (data) => {
      setPageUser("ana");
      expect(isPageUser(data)).toBe(false);
    },
  );
});
