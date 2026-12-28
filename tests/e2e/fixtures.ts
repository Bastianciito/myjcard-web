import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";

import { sampleState, type FakeState } from "../support/fake-api";
import { API_ORIGIN, WEB_ORIGIN } from "./ports";

type Change = {
  method: string;
  path: string;
  ifMatch: string | null;
  body?: unknown;
};

type Api = {
  seed: (state: FakeState) => Promise<void>;
  read: () => Promise<{ state: FakeState; changes: Change[] }>;
  update: (change: (state: FakeState) => void) => Promise<void>;
};

async function control(id: string, state?: FakeState) {
  const response = await fetch(`${API_ORIGIN}/__test__/${id}`, {
    ...(state && { method: "PUT", body: JSON.stringify(state) }),
  });
  return (await response.json()) as { state: FakeState; changes: Change[] };
}

export const test = base.extend<{ api: Api }>({
  api: async ({ context }, provide, testInfo) => {
    const session = `${testInfo.testId}-${testInfo.repeatEachIndex}`;
    await context.addCookies([
      {
        name: "__Host-session",
        value: session,
        domain: "localhost",
        path: "/",
        secure: true,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
    await context.route(`${WEB_ORIGIN}/api/v1/**`, async (route) => {
      const { pathname, search } = new URL(route.request().url());
      const response = await route.fetch({
        url: `${API_ORIGIN}${pathname}${search}`,
        headers: {
          ...(await route.request().allHeaders()),
          cookie: `__Host-session=${session}`,
        },
      });
      await route.fulfill({ response });
    });
    await control(session, sampleState());
    await provide({
      seed: async (state) => {
        await control(session, state);
      },
      read: () => control(session),
      update: async (change) => {
        const { state } = await control(session);
        change(state);
        await control(session, state);
      },
    });
    await context.unrouteAll({ behavior: "ignoreErrors" });
  },
});

export async function expectNoSeriousViolations(page: Page) {
  await page.waitForFunction(
    () =>
      !document.querySelector("fieldset:disabled") &&
      document
        .getAnimations()
        .every((animation) => animation.playState === "finished"),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const serious = violations
    .filter(({ impact }) => impact === "serious" || impact === "critical")
    .map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target)}`);
  expect(serious).toEqual([]);
}

export async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

export { expect };
