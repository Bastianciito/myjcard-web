import { messages } from "../../src/messages/es";
import { emptyState, uuid } from "../support/fake-api";
import { expect, test } from "./fixtures";

test("wp110_ac2_the_home_page_redirects_to_the_decks", async ({
  page,
  api,
}) => {
  void api;
  await page.goto("/");
  await expect(page).toHaveURL("/decks");
  await expect(
    page.getByRole("heading", { level: 1, name: messages.decks.heading }),
  ).toBeVisible();
});

test("wp110_ac3_an_empty_account_says_how_to_start", async ({ page, api }) => {
  await api.seed(emptyState());
  await page.goto("/decks");
  await expect(page.getByText(messages.decks.empty)).toBeVisible();
});

test("wp110_ac3_create_rename_move_and_delete", async ({ page, api }) => {
  void api;
  const deck = (name: string) => page.getByRole("group", { name });
  const dialog = page.getByRole("dialog");
  const open = async (name: string, action: string) => {
    const actions = deck(name).locator("details");
    if ((await actions.getAttribute("open")) === null) {
      await actions.locator("summary").click();
    }
    await actions.getByRole("button", { name: action }).click();
  };
  const press = (name: string) =>
    dialog.getByRole("button", { name, exact: true }).click();

  await page.goto("/decks");
  await page.getByRole("button", { name: messages.decks.create }).click();
  await dialog.getByLabel(messages.decks.name).fill("Alemán");
  await press(messages.decks.createSubmit);
  await expect(deck("Alemán")).toBeVisible();

  await open("Alemán", messages.decks.rename);
  await dialog.getByLabel(messages.decks.name).fill("Deutsch");
  await press(messages.common.save);
  await expect(deck("Deutsch")).toBeVisible();

  await open("Deutsch", messages.decks.move);
  await dialog.getByLabel(messages.decks.destination).selectOption(uuid(4));
  await press(messages.decks.move);
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("listitem").filter({ has: deck("Inglés") }),
  ).toContainText("Deutsch");

  await open("Inglés", messages.common.delete);
  await expect(dialog).toContainText("Inglés::Deutsch");
  await expect(dialog).toContainText(messages.decks.deleteCards);
  await press(messages.common.delete);
  await expect(deck("Inglés")).toHaveCount(0);
  await expect(deck("Deutsch")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { level: 1, name: messages.decks.heading }),
  ).toBeFocused();
});

test("wp110_ac4_the_detail_shows_path_counters_preset_and_study", async ({
  page,
  api,
}) => {
  void api;
  await page.goto("/decks");
  await page.getByRole("link", { name: "Vocabulario" }).click();
  await expect(page).toHaveURL(`/decks/${uuid(2)}`);
  await expect(
    page.getByRole("navigation", { name: messages.deck.path }),
  ).toContainText("Japonés");
  await expect(
    page.getByRole("link", { name: "Predeterminado" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: messages.deck.study }),
  ).toBeDisabled();
  await expect(page.getByText(messages.deck.studyUnavailable)).toBeVisible();
});

test("wp110_ac4_an_unknown_deck_is_not_found", async ({ page, api }) => {
  void api;
  const response = await page.goto(`/decks/${uuid(77)}`);
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: messages.notFound.heading }),
  ).toBeVisible();
});

test("wp110_ac6_a_change_in_another_tab_is_shown_and_repeated", async ({
  page,
  api,
}) => {
  await page.goto("/decks");
  const deck = page.getByRole("group", { name: "Inglés" });
  await deck.locator("summary").click();
  await deck.getByRole("button", { name: messages.decks.rename }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(messages.decks.name).fill("English");
  await api.update((state) => {
    Object.assign(state.decks[3]!, { name: "Anglais", version: 2 });
  });
  const save = dialog.getByRole("button", { name: messages.common.save });
  await save.click();
  await expect(dialog.getByRole("status")).toContainText(
    "Nombre: antes «Inglés», ahora «Anglais».",
  );
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("group", { name: "English" })).toBeVisible();
  const { changes } = await api.read();
  expect(changes.map(({ ifMatch }) => ifMatch)).toEqual(['"1"', '"2"']);
});

test("wp110_ac7_an_expired_session_leads_to_the_login", async ({
  page,
  api,
}) => {
  await page.goto("/decks");
  await api.update((state) => {
    state.isExpired = true;
  });
  await page.getByRole("button", { name: messages.decks.create }).click();
  await page.getByRole("dialog").getByLabel(messages.decks.name).fill("x");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: messages.decks.createSubmit })
    .click();
  await expect(page).toHaveURL("/login");
});

test("wp110_ac7_an_expired_session_leads_to_the_login_when_reading", async ({
  page,
  api,
}) => {
  await api.update((state) => {
    state.isExpired = true;
  });
  await page.goto("/decks");
  await expect(page).toHaveURL("/login");
});

test("wp110_ac7_a_deck_is_created_and_deleted_with_the_keyboard", async ({
  page,
  api,
  browserName,
}) => {
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  const tabTo = async (name: string) => {
    const target = page.getByRole("button", { name, exact: true });
    for (let presses = 0; presses < 40; presses += 1) {
      if (await target.evaluate((node) => node === document.activeElement)) {
        return;
      }
      await page.keyboard.press(tab);
    }
    await expect(target).toBeFocused();
  };

  await page.goto("/decks");
  await tabTo(messages.decks.create);
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog").getByLabel(messages.decks.name),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    page.getByRole("button", { name: messages.decks.create }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Alemán");
  await page.keyboard.press("Enter");
  const created = page.getByRole("group", { name: "Alemán" });
  await expect(created).toBeVisible();
  await expect(
    page.getByRole("button", { name: messages.decks.create }),
  ).toBeFocused();

  const actions = created.locator("summary");
  await actions.focus();
  await page.keyboard.press("Enter");
  await tabTo(messages.common.delete);
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const confirm = dialog.getByRole("button", { name: messages.common.delete });
  for (let presses = 0; presses < 5; presses += 1) {
    if (await confirm.evaluate((node) => node === document.activeElement)) {
      break;
    }
    await page.keyboard.press(tab);
  }
  await expect(confirm).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(created).toBeHidden();
  await expect(
    page.getByRole("heading", { name: messages.decks.heading }),
  ).toBeFocused();
  const { state } = await api.read();
  expect(state.decks.map(({ name }) => name)).not.toContain("Alemán");
});

test("wp110_ac4_the_preset_of_a_deck_is_changed_on_its_page", async ({
  page,
  api,
}) => {
  await page.goto(`/decks/${uuid(4)}`);
  await page
    .getByLabel(messages.deck.changePreset)
    .selectOption({ label: "Intensivo" });
  await api.update((state) => {
    Object.assign(state.decks[3]!, { name: "Anglais", version: 2 });
  });
  const save = page.getByRole("button", { name: messages.deck.savePreset });
  await save.click();
  await expect(page.getByRole("status")).toContainText(
    "Nombre: antes «Inglés», ahora «Anglais».",
  );
  await save.click();
  await expect(page.getByRole("link", { name: "Intensivo" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText(messages.deck.presetSaved);
  const { state } = await api.read();
  expect(state.decks[3]?.preset_id).toBe(uuid(901));
});

test("wp110_ac7_focus_returns_after_cancel_and_after_saving", async ({
  page,
  api,
}) => {
  void api;
  await page.goto("/decks");
  const deck = page.getByRole("group", { name: "Inglés" });
  await deck.locator("summary").click();
  const rename = deck.getByRole("button", { name: messages.decks.rename });
  const dialog = page.getByRole("dialog");
  const cancel = dialog.getByRole("button", { name: messages.common.cancel });

  await rename.click();
  await cancel.click();
  await expect(rename).toBeFocused();

  await rename.click();
  await dialog.getByLabel(messages.decks.name).fill("Zulú");
  await dialog.getByRole("button", { name: messages.common.save }).click();
  const renamed = page.getByRole("group", { name: "Zulú" });
  await expect(dialog).toBeHidden();
  await expect(
    renamed.getByRole("button", { name: messages.decks.rename }),
  ).toBeFocused();

  await renamed.getByRole("button", { name: messages.decks.move }).click();
  await dialog
    .getByLabel(messages.decks.destination)
    .selectOption({ label: "Japonés" });
  await dialog.getByRole("button", { name: messages.decks.move }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: "Zulú" })).toBeFocused();
});
