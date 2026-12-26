import type { Page } from "@playwright/test";

import { messages } from "../../src/messages/es";
import { uuid } from "../support/fake-api";
import { expect, test } from "./fixtures";

const { fields } = messages.presets;

test("wp110_ac5_create_edit_and_delete_a_preset", async ({ page, api }) => {
  void api;
  const save = () =>
    page.getByRole("button", { name: messages.common.save }).click();
  await page.goto("/settings/presets");
  await page.getByRole("button", { name: messages.presets.create }).click();
  await page.getByLabel(fields.name.label, { exact: true }).fill("Idiomas");
  await save();
  await expect(
    page.getByRole("heading", { level: 2, name: "Idiomas" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Editar Idiomas" }).click();
  await page.getByLabel(fields.desired_retention.label).fill("0,5");
  await save();
  await expect(page.getByText(fields.desired_retention.invalid)).toBeVisible();
  await expect(page.getByLabel(fields.desired_retention.label)).toBeFocused();
  await page.getByLabel(fields.desired_retention.label).fill("0,85");
  await save();
  await expect(page.getByText("Retención: 0,85")).toBeVisible();

  await page.getByRole("button", { name: "Borrar Idiomas" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: messages.common.delete })
    .click();
  await expect(page.getByText("Idiomas")).toHaveCount(0);
});

test("wp110_ac6_a_preset_changed_in_another_tab", async ({ page, api }) => {
  await page.goto("/settings/presets");
  await page.getByRole("button", { name: "Editar Intensivo" }).click();
  await page.getByLabel(fields.reviews_per_day.label).fill("300");
  await api.update((state) => {
    const other = state.presets[1]!;
    other.version = 2;
    other.options.new_per_day = 5;
  });
  const save = page.getByRole("button", { name: messages.common.save });
  await save.click();
  await expect(page.getByRole("status")).toContainText(
    "Cartas nuevas al día: antes «40», ahora «5».",
  );
  await expect(page.getByLabel(fields.new_per_day.label)).toHaveValue("5");
  await save.click();
  await expect(page.getByRole("listitem")).toHaveCount(2);
  const { state } = await api.read();
  expect(state.presets[1]?.options).toMatchObject({
    new_per_day: 5,
    reviews_per_day: 300,
  });
});

test("wp110_ac7_a_401_with_a_good_session_keeps_the_unsaved_text", async ({
  page,
  api,
}) => {
  void api;
  await page.goto("/settings/presets");
  await page.getByRole("button", { name: "Editar Intensivo" }).click();
  const name = page.getByLabel(fields.name.label, { exact: true });
  await name.fill("Sin guardar");
  await page.route(
    "**/api/v1/presets/*",
    (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/problem+json",
        body: JSON.stringify({ code: "unauthorized", status: 401 }),
      }),
    { times: 1 },
  );
  const save = page.getByRole("button", { name: messages.common.save });
  await save.click();
  await expect(page.getByText(messages.problems.unauthorized)).toBeVisible();
  await expect(page).toHaveURL("/settings/presets");
  await expect(name).toHaveValue("Sin guardar");
  await save.click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Sin guardar" }),
  ).toBeVisible();
});

test("wp110_ac7_focus_returns_after_the_delete_dialog", async ({
  page,
  api,
}) => {
  void api;
  await page.goto("/settings/presets");
  const remove = page.getByRole("button", { name: "Borrar Intensivo" });
  const dialog = page.getByRole("dialog");
  await remove.click();
  await dialog.getByRole("button", { name: messages.common.cancel }).click();
  await expect(remove).toBeFocused();
  await remove.click();
  await dialog.getByRole("button", { name: messages.common.delete }).click();
  await expect(remove).toBeHidden();
  await expect(
    page.getByRole("heading", { level: 1, name: messages.presets.heading }),
  ).toBeFocused();
});

const BERTA = { id: uuid(998), username: "berta" };

async function writeAsAna(page: Page) {
  await page.goto("/settings/presets");
  await page.getByRole("button", { name: "Editar Intensivo" }).click();
  await page
    .getByLabel(fields.name.label, { exact: true })
    .fill("Texto de Ana");
}

const save = (page: Page) =>
  page.getByRole("button", { name: messages.common.save }).click();

for (const [status, code] of [
  [401, "unauthorized"],
  [403, "csrf_invalid"],
] as const) {
  test(`wp110_ac7_the_session_of_another_user_leads_to_the_login_after_${code}`, async ({
    page,
    api,
  }) => {
    await writeAsAna(page);
    await save(page);
    await page.getByRole("button", { name: "Editar Texto de Ana" }).click();
    await page
      .getByLabel(fields.name.label, { exact: true })
      .fill("Sin guardar");
    await api.update((state) => {
      state.user = BERTA;
    });
    const sent: string[] = [];
    await page.route("**/api/v1/presets/*", (route) => {
      sent.push(route.request().method());
      return route.fulfill({
        status,
        contentType: "application/problem+json",
        body: JSON.stringify({ code, status }),
      });
    });
    await save(page);
    await expect(page).toHaveURL("/login");
    expect(sent).toEqual(["PATCH"]);
  });
}

test("wp110_ac7_nothing_is_sent_when_the_session_is_of_another_user", async ({
  page,
  api,
}) => {
  await writeAsAna(page);
  await api.update((state) => {
    state.user = BERTA;
  });
  await save(page);
  await expect(page).toHaveURL("/login");
  const { changes } = await api.read();
  expect(changes).toEqual([]);
});

test("wp110_ac7_a_logout_refused_for_a_good_session_is_not_done", async ({
  page,
  api,
}) => {
  void api;
  await page.goto("/decks");
  await page.route(
    "**/api/v1/auth/logout",
    (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/problem+json",
        body: JSON.stringify({ code: "unauthorized", status: 401 }),
      }),
    { times: 1 },
  );
  const leave = page.getByRole("button", { name: messages.session.signOut });
  await leave.click();
  await expect(page.getByText(messages.session.signOutKept)).toBeVisible();
  await expect(page).toHaveURL("/decks");
  await leave.click();
  await expect(page).toHaveURL("/login");
});
