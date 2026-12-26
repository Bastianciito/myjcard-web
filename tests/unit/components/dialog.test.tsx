import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Dialog } from "@/components/ui/dialog";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("WP-110 AC7 the dialog gives the focus back to the browser", () => {
  it("wp110_ac7_it_closes_while_still_in_the_page", () => {
    const connected: boolean[] = [];
    const close = HTMLDialogElement.prototype.close;
    vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (
      this: HTMLDialogElement,
    ) {
      connected.push(this.isConnected);
      close.call(this);
    });
    const view = render(
      <Dialog title="t" onClose={() => {}}>
        x
      </Dialog>,
    );
    view.unmount();
    expect(connected).toEqual([true]);
  });
});
