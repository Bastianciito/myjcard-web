import type { Locator, Page } from "@playwright/test";

import { messages } from "../../src/messages/es";
import { sampleState, uuid } from "../support/fake-api";
import { note, noteId, noteTypes } from "../support/fake-notes";
import { expect, test } from "./fixtures";

const [, REVERSIBLE] = noteTypes();

function notesState() {
  return {
    ...sampleState(),
    notes: [note(1, REVERSIBLE!, ["perro", "inu"], uuid(2), { tags: ["n5"] })],
  };
}

async function openUnstarted(page: Page, path: string) {
  let start!: () => void;
  const held = new Promise<void>((resolve) => {
    start = resolve;
  });
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(path, { waitUntil: "commit" });
  return start;
}

async function startWithDisabledControls(
  start: () => void,
  ...controls: Locator[]
) {
  try {
    for (const control of controls) {
      await expect(control).toBeDisabled();
    }
  } finally {
    start();
  }
}

async function started(element: Locator) {
  await expect
    .poll(() =>
      element.evaluate((node) =>
        Object.keys(node).some((key) => key.startsWith("__reactProps")),
      ),
    )
    .toBe(true);
}

const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const sent = async (
  read: () => Promise<{ changes: { path: string; body?: unknown }[] }>,
) => (await read()).changes.map(({ path, body }) => ({ path, body }));

test("wp111_ac6_text_typed_before_the_page_starts_reaches_a_new_note", async ({
  page,
  api,
}) => {
  await api.seed(notesState());
  const start = await openUnstarted(page, "/notes/new");
  await startWithDisabledControls(
    start,
    page.getByLabel(messages.note.deck),
    field(page, "Anverso"),
    field(page, "Reverso"),
    field(page, messages.note.tags),
    button(page, messages.note.create),
  );
  await page.getByLabel(messages.note.deck).selectOption(uuid(3));
  await field(page, "Anverso").fill("日本語の勉強");
  await field(page, "Reverso").fill("estudio");
  await field(page, messages.note.tags).fill("n5");

  await started(field(page, "Anverso"));
  await button(page, messages.note.create).click();
  await expect(page.getByText(messages.note.created)).toBeVisible();
  expect(await sent(api.read)).toEqual([
    {
      path: `/api/v1/decks/${uuid(3)}/notes`,
      body: {
        note_type: noteTypes()[0]!.id,
        fields: { Anverso: "日本語の勉強", Reverso: "estudio" },
        tags: ["n5"],
      },
    },
  ]);
});

test("wp111_ac6_text_typed_before_the_page_starts_reaches_a_saved_note", async ({
  page,
  api,
}) => {
  await api.seed(notesState());
  const start = await openUnstarted(page, `/notes/${noteId(1)}`);
  await startWithDisabledControls(
    start,
    field(page, "Reverso"),
    field(page, messages.note.tags),
  );
  await field(page, "Reverso").fill("いぬ、早い");
  await field(page, messages.note.tags).fill("n5 animal");

  await started(field(page, "Reverso"));
  await expect(field(page, "Reverso")).toHaveValue("いぬ、早い");
  await button(page, messages.common.save).click();
  await expect(page.getByText(messages.note.saved)).toBeVisible();
  expect(await sent(api.read)).toEqual([
    {
      path: `/api/v1/notes/${noteId(1)}`,
      body: { fields: { Reverso: "いぬ、早い" }, tags: ["n5", "animal"] },
    },
  ]);
});

test("wp111_ac6_saving_before_the_page_starts_does_not_reload_it", async ({
  page,
  api,
}) => {
  await api.seed(notesState());
  const start = await openUnstarted(page, `/notes/${noteId(1)}`);
  await startWithDisabledControls(start, button(page, messages.common.save));
  await field(page, "Reverso").fill("いぬ");
  await button(page, messages.common.save).click();

  await expect(page.getByText(messages.note.saved)).toBeVisible();
  await expect(page).toHaveURL(`/notes/${noteId(1)}`);
});

test("wp111_ac6_a_preset_chosen_before_the_page_starts_is_saved", async ({
  page,
  api,
}) => {
  await api.seed(sampleState());
  const start = await openUnstarted(page, `/decks/${uuid(2)}`);
  const preset = page.getByLabel(messages.deck.changePreset);
  await startWithDisabledControls(start, preset);
  await preset.selectOption(uuid(901));

  await started(preset);
  await button(page, messages.deck.savePreset).click();
  await expect(page.getByText(messages.deck.presetSaved)).toBeVisible();
  expect(await sent(api.read)).toEqual([
    { path: `/api/v1/decks/${uuid(2)}`, body: { preset_id: uuid(901) } },
  ]);
});

test("wp111_ac2_a_search_typed_before_the_page_starts_is_kept", async ({
  page,
  api,
}) => {
  await api.seed(notesState());
  const start = await openUnstarted(page, "/notes");
  const search = page.getByLabel(messages.notes.searchLabel);
  try {
    await search.fill("tag:n5");
  } finally {
    start();
  }
  await started(search);
  await expect(search).toHaveValue("tag:n5");
  await button(page, messages.notes.search).click();
  await expect(page).toHaveURL("/notes?q=tag%3An5");
});

test("wp111_ac6_credentials_typed_before_the_page_starts_are_sent", async ({
  page,
  api,
}) => {
  await api.seed(sampleState());
  const start = await openUnstarted(page, "/login");
  try {
    await field(page, messages.login.username).fill("ana");
    await field(page, messages.login.password).fill("una clave larga");
  } finally {
    start();
  }
  await started(field(page, messages.login.username));
  const request = page.waitForRequest("**/api/v1/auth/login");
  await button(page, messages.login.submit).click();
  expect((await request).postDataJSON()).toEqual({
    username: "ana",
    password: "una clave larga",
  });
});

test("wp111_ac9_deck_actions_wait_for_the_frame_to_start", async ({
  page,
  api,
}) => {
  await api.seed(sampleState());
  const start = await openUnstarted(page, "/decks");
  const deck = page.getByRole("group", { name: "Inglés" });
  const rename = deck.getByRole("button", { name: messages.decks.rename });
  try {
    await deck.locator("summary").click();
    await expect(rename).toBeDisabled();
  } finally {
    start();
  }
  await rename.click();
  await expect(
    page.getByRole("dialog").getByLabel(messages.decks.name),
  ).toBeEditable();
});
