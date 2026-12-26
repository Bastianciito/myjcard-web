import { messages } from "../../src/messages/es";
import { uuid } from "../support/fake-api";
import {
  expect,
  expectNoSeriousViolations,
  expectNoSidewaysScroll,
  test,
} from "./fixtures";

const SCREENS = [
  { path: "/login", heading: messages.login.heading },
  { path: "/decks", heading: messages.decks.heading },
  { path: `/decks/${uuid(2)}`, heading: "Vocabulario" },
  { path: "/settings/presets", heading: messages.presets.heading },
];

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`WP-110 AC8 axe in ${colorScheme}`, () => {
    test.use({ colorScheme });

    for (const { path, heading } of SCREENS) {
      test(`wp110_ac8_no_serious_violation_on ${path}`, async ({
        page,
        api,
      }) => {
        void api;
        await page.goto(path);
        await expect(
          page.getByRole("heading", { level: 1, name: heading }),
        ).toBeVisible();
        if (path === "/settings/presets") {
          await expect(page.getByRole("listitem")).toHaveCount(2);
        }
        await expectNoSeriousViolations(page);
      });
    }

    test("wp110_ac8_no_serious_violation_in_the_dialogs_and_the_editor", async ({
      page,
      api,
    }) => {
      void api;
      await page.goto("/decks");
      const deck = page.getByRole("group", { name: "Japonés" });
      await deck.getByText(messages.decks.actions, { exact: true }).click();
      await expectNoSeriousViolations(page);
      for (const action of [
        messages.decks.move,
        messages.common.delete,
        messages.decks.rename,
      ]) {
        await deck.getByRole("button", { name: action }).click();
        await expectNoSeriousViolations(page);
        await page.keyboard.press("Escape");
        await expect(page.getByRole("dialog")).toBeHidden();
      }
      await page.goto("/settings/presets");
      await page.getByRole("button", { name: "Editar Intensivo" }).click();
      await page
        .getByLabel(messages.presets.fields.new_per_day.label)
        .fill("10000");
      await page.getByRole("button", { name: messages.common.save }).click();
      await expect(
        page.getByText(messages.presets.fields.new_per_day.invalid),
      ).toBeVisible();
      await expectNoSeriousViolations(page);
    });
  });
}

test.describe("WP-110 AC7 mobile first", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  for (const { path, heading } of SCREENS) {
    test(`wp110_ac7_no_sideways_scroll_at_320_px ${path}`, async ({
      page,
      api,
    }) => {
      await api.update((state) => {
        state.decks.push({
          ...state.decks[0]!,
          id: uuid(50),
          name: "M".repeat(100),
        });
      });
      await page.goto(path);
      await expect(
        page.getByRole("heading", { level: 1, name: heading }),
      ).toBeVisible();
      await expectNoSidewaysScroll(page);
    });
  }
});

test("wp110_ac7_dark_mode_follows_the_system", async ({ page, api }) => {
  void api;
  const background = () =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/decks");
  const light = await background();
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await background()).not.toBe(light);
});
