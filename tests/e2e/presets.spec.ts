import { messages } from "../../src/messages/es";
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
