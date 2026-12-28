import type { Page } from "@playwright/test";

import type { components } from "../../src/lib/api/schema";
import { WEB_ORIGIN } from "./ports";
import { messages } from "../../src/messages/es";
import { sampleState, uuid, type FakeState } from "../support/fake-api";
import { note, noteId, noteTypes } from "../support/fake-notes";
import {
  expect,
  expectNoSeriousViolations,
  expectNoSidewaysScroll,
  test,
} from "./fixtures";

const [, REVERSIBLE, CLOZE] = noteTypes();
const { cards } = messages.note;

function notesState(changes: Partial<FakeState> = {}): FakeState {
  return {
    ...sampleState(),
    notes: [
      note(1, REVERSIBLE!, ["perro", "inu"], uuid(2), { tags: ["n5"] }),
      note(2, CLOZE!, ["{{c1::uno}} y {{c2::dos}}", ""], uuid(3)),
    ],
    ...changes,
  };
}

const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
const card = (page: Page, name: string) => page.getByRole("group", { name });
const act = (page: Page, label: string, name: string) =>
  card(page, name)
    .getByRole("button", { name: cards.actionOf(label, name) })
    .click();

test("wp114_external_search_needs_explicit_submission", async ({
  page,
  api,
}) => {
  await api.seed(notesState());
  const source = "https://external.invalid/";
  await page.route(source, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<a href="${WEB_ORIGIN}/notes?q=perro">Notas</a>`,
    }),
  );
  await page.goto(source);
  await page.getByRole("link", { name: "Notas" }).click();
  await expect(page.getByLabel(messages.notes.searchLabel)).toHaveValue(
    "perro",
  );
  await expect(page.getByText(messages.notes.pendingSearch)).toBeVisible();
  await expect(page.getByRole("link", { name: "perro" })).toHaveCount(0);
  await expectNoSeriousViolations(page);
  await press(page, messages.notes.search);
  await expect(page.getByRole("link", { name: "perro" })).toBeVisible();
});

test("wp111_ac2_search_pages_and_their_texts", async ({ page, api }) => {
  await api.seed(notesState({ pageSize: 1 }));
  await page.goto("/decks");
  await page.getByRole("link", { name: messages.nav.notes }).click();
  await expect(page.getByRole("link", { name: "perro" })).toBeVisible();
  await page.getByRole("link", { name: messages.notes.nextPage }).click();
  await expect(page).toHaveURL("/notes?cursor=1");
  await expect(page.getByRole("link", { name: /uno/ })).toBeVisible();
  await page.getByRole("link", { name: messages.notes.firstPage }).click();
  await expect(page).toHaveURL("/notes");

  const search = page.getByLabel(messages.notes.searchLabel);
  await search.fill("tag:n5");
  await search.press("Enter");
  await expect(page).toHaveURL("/notes?q=tag%3An5");
  await expect(page.getByRole("link", { name: "perro" })).toBeVisible();
  await search.fill('"sin cerrar');
  await press(page, messages.notes.search);
  await expect(page.getByText(messages.notes.invalidSearch(1))).toBeVisible();
  await search.fill("gato");
  await search.press("Enter");
  await expect(page.getByText(messages.notes.noResults)).toBeVisible();

  await api.update((state) => {
    state.searchRefusal = "search_too_slow";
  });
  await search.fill("lenta");
  await search.press("Enter");
  await expect(page.getByText(messages.notes.slowSearch)).toBeVisible();
  await api.update((state) => {
    delete state.searchRefusal;
  });
  await press(page, messages.common.retry);
  await expect(page.getByText(messages.notes.noResults)).toBeVisible();

  await page.getByText(messages.notes.searchHelp.title).click();
  await expect(page.getByText("prop:lapses>3")).toBeVisible();
});

test("wp111_ac2_an_old_page_fetches_nothing_on_its_own", async ({
  page,
  api,
}) => {
  await api.seed(notesState());
  const searches: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).searchParams.get("q") === "perro") {
      searches.push(request.url());
    }
  });
  await page.goto("/notes?q=perro&cursor=old");
  const first = page.getByRole("link", { name: messages.notes.firstPage });
  await expect(first).toBeVisible();
  await expect(
    page.getByRole("button", { name: messages.session.signOut }),
  ).toBeEnabled();
  await first.hover();
  await page.waitForLoadState("networkidle");
  expect(searches).toHaveLength(1);
});

test("wp111_ac3_a_note_is_added_and_then_another", async ({ page, api }) => {
  await api.seed(notesState());
  await page.goto("/notes");
  await page.getByRole("link", { name: messages.notes.create }).click();
  await page.getByLabel(messages.note.deck).selectOption(uuid(3));
  await field(page, "Anverso").fill("gato");
  await field(page, "Reverso").fill("neko");
  await field(page, messages.note.tags).fill("N5");
  await press(page, messages.note.create);
  await expect(page.getByText(messages.note.created)).toBeVisible();
  await expect(field(page, "Anverso")).toHaveValue("");
  await expect(field(page, "Anverso")).toBeFocused();
  await expect(field(page, messages.note.tags)).toHaveValue("n5");
  await expect(page.getByLabel(messages.note.deck)).toHaveValue(uuid(3));

  await field(page, "Anverso").fill("gato");
  await press(page, messages.note.create);
  await expect(page.getByText(messages.note.duplicate)).toBeVisible();
  await expect(field(page, "Anverso")).toBeFocused();
  const { changes } = await api.read();
  expect(changes[0]?.path).toBe(`/api/v1/decks/${uuid(3)}/notes`);
});

test("wp111_ac4_edit_cards_and_delete", async ({ page, api }) => {
  await api.seed(notesState());
  await page.goto("/notes");
  await page.getByRole("link", { name: "perro" }).click();
  await expect(page).toHaveURL(`/notes/${noteId(1)}`);
  await field(page, "Reverso").fill("いぬ");
  await press(page, messages.common.save);
  await expect(page.getByText(messages.note.saved)).toBeVisible();

  await act(page, cards.suspend, "Directa");
  await expect(card(page, "Directa")).toContainText(cards.suspended);
  await act(page, cards.bury, "Directa");
  await expect(card(page, "Directa")).toContainText(cards.buried);
  await act(page, cards.move, "Directa");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(cards.destination).selectOption(uuid(4));
  await dialog.getByRole("button", { name: cards.move }).click();
  await expect(card(page, "Directa")).toContainText("Inglés");
  await act(page, cards.reset, "Directa");
  await expect(dialog).toContainText(cards.resetWarning);
  await dialog.getByRole("button", { name: cards.reset }).click();
  await expect(dialog).toBeHidden();

  await press(page, messages.note.delete);
  await expect(dialog).toContainText(messages.note.deleteWarning(2));
  await dialog.getByRole("button", { name: messages.common.delete }).click();
  await expect(page).toHaveURL("/notes");
  await expect(page.getByRole("link", { name: "perro" })).toHaveCount(0);
  const { changes } = await api.read();
  expect(changes.map(({ method }) => method)).toEqual([
    "PATCH",
    "PATCH",
    "PATCH",
    "PATCH",
    "PATCH",
    "DELETE",
  ]);
});

test("wp111_ac5_cards_are_deleted_only_after_confirming", async ({
  page,
  api,
}) => {
  const seed = notesState();
  const secondId = seed.notes[1]!.cards[1]!.id;
  await api.seed(seed);
  await page.goto(`/notes/${noteId(2)}`);
  await field(page, "Texto").fill("{{c1::uno}} y dos");
  await press(page, messages.common.save);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Hueco 2 (Japonés::Kanji)");
  await expect(dialog).toContainText(messages.note.emptiedHistory);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await press(page, messages.common.save);
  await dialog
    .getByRole("button", { name: messages.note.emptiedConfirm })
    .click();
  await expect(page.getByText(messages.note.saved)).toBeVisible();
  await expect(card(page, "Hueco 2")).toHaveCount(0);
  const { changes } = await api.read();
  expect(
    changes.map(
      ({ body }) => (body as components["schemas"]["NoteUpdate"]).delete_cards,
    ),
  ).toEqual([undefined, undefined, [secondId]]);
});

test("wp114_a_new_empty_card_requires_another_confirmation", async ({
  page,
  api,
}) => {
  const state = notesState();
  const cards = state.notes[1]!.cards;
  await api.seed(state);
  await page.goto(`/notes/${noteId(2)}`);
  await field(page, "Texto").fill("{{c1::uno}} y dos");
  await press(page, messages.common.save);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Hueco 2");
  await api.update((next) => {
    next.notes[1]!.cards.push({ ...cards[1]!, ord: 3, id: uuid(555) });
  });
  await press(page, messages.note.emptiedConfirm);
  await expect(dialog).toContainText("Hueco 3");
  await expect(dialog).toContainText("Hueco 2");
  await expectNoSeriousViolations(page);
  await press(page, messages.common.cancel);
  await expect(dialog).toBeHidden();
  const result = await api.read();
  expect(result.state.notes[1]!.cards).toHaveLength(3);
  expect(result.changes.map((change) => change.body)).toEqual([
    { fields: { Texto: "{{c1::uno}} y dos" }, delete_cards: [cards[1]!.id] },
  ]);
  await expect(field(page, "Texto")).toHaveValue("{{c1::uno}} y dos");
});

test("wp111_ac6_a_412_keeps_my_text_and_the_next_save_wins", async ({
  page,
  api,
}) => {
  await api.seed(notesState());
  await page.goto(`/notes/${noteId(1)}`);
  await field(page, "Reverso").fill("mío");
  await api.update((state) => {
    Object.assign(state.notes[0]!, {
      fields: { Anverso: "suyo", Reverso: "inu" },
      version: 2,
    });
  });
  await press(page, messages.common.save);
  await expect(page.getByText(messages.note.changedElsewhere)).toBeVisible();
  await expect(field(page, "Anverso")).toHaveValue("suyo");
  await expect(field(page, "Reverso")).toHaveValue("mío");
  await press(page, messages.common.save);
  await expect(page.getByText(messages.note.saved)).toBeVisible();
});

test("wp111_ac6_401_and_network_errors_keep_the_text", async ({
  page,
  api,
}) => {
  await api.seed(notesState());
  await page.goto(`/notes/${noteId(1)}`);
  await field(page, "Reverso").fill("mío");
  await page.route(
    "**/api/v1/notes/*",
    (route) => route.abort("connectionrefused"),
    { times: 1 },
  );
  await press(page, messages.common.save);
  await expect(page.getByText(messages.problems.offline)).toBeVisible();
  await page.route(
    "**/api/v1/notes/*",
    (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/problem+json",
        body: JSON.stringify({ code: "unauthorized", status: 401 }),
      }),
    { times: 1 },
  );
  await press(page, messages.common.save);
  await expect(page.getByText(messages.problems.unauthorized)).toBeVisible();
  await expect(field(page, "Reverso")).toHaveValue("mío");
  await press(page, messages.common.save);
  await expect(page.getByText(messages.note.saved)).toBeVisible();
});

test("wp111_ac6_a_link_and_the_logout_ask_before_losing_text", async ({
  page,
  api,
}) => {
  await api.seed(notesState());
  await page.goto("/notes/new");
  await field(page, "Anverso").fill("gato");
  const asked: string[] = [];
  let answer = false;
  page.on("dialog", async (dialog) => {
    asked.push(dialog.message());
    await (answer ? dialog.accept() : dialog.dismiss());
  });
  await page.getByRole("link", { name: messages.nav.decks }).click();
  await press(page, messages.session.signOut);
  await expect.poll(() => asked.length).toBe(2);
  expect(asked[0]).toBe(messages.unsaved.confirm);
  await expect(page).toHaveURL("/notes/new");
  await expect(field(page, "Anverso")).toHaveValue("gato");
  answer = true;
  await page.getByRole("link", { name: messages.nav.decks }).click();
  await expect(page).toHaveURL("/decks");
  expect(asked).toHaveLength(3);
});

test("wp111_ac6_going_back_asks_before_losing_text", async ({ page, api }) => {
  await api.seed(notesState());
  await page.goto("/notes");
  await page.getByRole("link", { name: "perro" }).click();
  await expect(page).toHaveURL(`/notes/${noteId(1)}`);
  await field(page, "Reverso").click();
  await field(page, "Reverso").pressSequentially(" mío");
  const asked: string[] = [];
  let answer = false;
  page.on("dialog", async (dialog) => {
    asked.push(dialog.message());
    await (answer ? dialog.accept() : dialog.dismiss());
  });
  await page.evaluate(() => history.back());
  await expect.poll(() => asked.length).toBe(1);
  await expect(page).toHaveURL(`/notes/${noteId(1)}`);
  await expect(field(page, "Reverso")).toHaveValue("inu mío");
  answer = true;
  await page.evaluate(() => history.back());
  await expect(page).toHaveURL("/notes");
  await expect(page.getByRole("link", { name: "perro" })).toBeVisible();
  expect(asked).toHaveLength(2);
});

test("wp111_ac6_reloading_asks_before_losing_text", async ({ page, api }) => {
  await api.seed(notesState());
  await page.goto("/notes/new");
  await field(page, "Anverso").click();
  await field(page, "Anverso").pressSequentially("gato");
  const asked: string[] = [];
  page.on("dialog", async (dialog) => {
    asked.push(dialog.type());
    await dialog.dismiss();
  });
  await page.evaluate(() => {
    setTimeout(() => location.reload(), 0);
  });
  await expect.poll(() => asked).toEqual(["beforeunload"]);
  await expect(field(page, "Anverso")).toHaveValue("gato");
});

test("wp111_ac8_html_in_a_note_stays_text", async ({ page, api }) => {
  const written = '<img src="/x" onerror="window.pwned=1"> ![a](media:x)';
  const state = notesState();
  state.notes[0]!.fields.Anverso = written;
  await api.seed(state);
  await page.goto("/notes");
  await expect(page.getByRole("link", { name: written })).toBeVisible();
  await page.getByRole("link", { name: written }).click();
  await expect(field(page, "Anverso")).toHaveValue(written);
  await expect(page.locator("main img")).toHaveCount(0);
  expect(await page.evaluate(() => "pwned" in window)).toBe(false);
});

test("wp111_ac9_a_frame_that_comes_back_with_another_user_leaves", async ({
  page,
  api,
}) => {
  await page.goto("/decks");
  const deck = page.getByRole("group", { name: "Inglés" });
  await deck.locator("summary").click();
  await deck.getByRole("button", { name: messages.decks.rename }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(messages.decks.name).fill("English");
  const rendered = page.waitForResponse((response) => {
    const headers = response.request().headers();
    return headers["rsc"] === "1" && !("next-router-prefetch" in headers);
  });
  await press(page, messages.common.save);
  await expect(dialog).toBeHidden();
  await (await rendered).finished();
  await api.update((state) => {
    state.user = { id: uuid(998), username: "berta" };
  });
  const renamed = page.getByRole("group", { name: "English" });
  await expect(renamed).toBeVisible();
  const actions = renamed.locator("details");
  if ((await actions.getAttribute("open")) === null) {
    await actions.locator("summary").click();
  }
  await renamed.getByRole("button", { name: messages.decks.rename }).click();
  await dialog.getByLabel(messages.decks.name).fill("Anglais");
  await press(page, messages.common.save);
  await expect(page).toHaveURL("/login");
});

test("wp111_ac10_a_note_is_added_with_the_keyboard", async ({ page, api }) => {
  await api.seed(notesState());
  await page.goto("/notes/new");
  await expect(field(page, "Anverso")).toBeEnabled();
  await field(page, "Anverso").focus();
  await page.keyboard.type("gato");
  await page.keyboard.press("Tab");
  await expect(field(page, "Reverso")).toBeFocused();
  await page.keyboard.type("neko");
  await field(page, messages.note.tags).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByText(messages.note.created)).toBeVisible();
});

const SCREENS = [
  { path: "/notes", heading: messages.notes.heading },
  { path: "/notes/new", heading: messages.note.newHeading },
  { path: `/notes/${noteId(1)}`, heading: messages.note.editHeading },
];

async function openHelp(page: Page) {
  for (const summary of await page.locator("summary").all()) {
    await summary.click();
  }
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`WP-111 AC10 axe in ${colorScheme}`, () => {
    test.use({ colorScheme });

    for (const { path, heading } of SCREENS) {
      test(`wp111_ac10_no_serious_violation_on ${path}`, async ({
        page,
        api,
      }) => {
        await api.seed(notesState({ pageSize: 1 }));
        await page.goto(path);
        await expect(
          page.getByRole("heading", { level: 1, name: heading }),
        ).toBeVisible();
        await openHelp(page);
        await expectNoSeriousViolations(page);
      });
    }

    test("wp111_ac10_no_serious_violation_in_errors_and_dialogs", async ({
      page,
      api,
    }) => {
      await api.seed(notesState());
      await page.goto("/notes?q=%22x");
      await expect(
        page.getByText(messages.notes.invalidSearch(1)),
      ).toBeVisible();
      await expectNoSeriousViolations(page);
      await page.goto(`/notes/${noteId(2)}`);
      await field(page, "Texto").fill("{{c1::uno}}");
      await press(page, messages.common.save);
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoSeriousViolations(page);
      await page.keyboard.press("Escape");
      for (const label of [cards.move, cards.reset]) {
        await act(page, label, "Hueco 1");
        await expectNoSeriousViolations(page);
        await page.keyboard.press("Escape");
      }
      await press(page, messages.note.delete);
      await expectNoSeriousViolations(page);
      await page.keyboard.press("Escape");
      await field(page, "Texto").fill("x".repeat(20_001));
      await press(page, messages.common.save);
      await expect(page.getByText(messages.note.fieldTooLong)).toBeVisible();
      await expectNoSeriousViolations(page);
    });
  });
}

test.describe("WP-111 AC10 mobile first", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  for (const { path, heading } of SCREENS) {
    test(`wp111_ac10_no_sideways_scroll_at_320_px ${path}`, async ({
      page,
      api,
    }) => {
      const state = notesState();
      const long = "M".repeat(100);
      state.notes[0]!.fields.Anverso = "M".repeat(400);
      state.notes[0]!.tags = [long];
      state.decks[1]!.name = long;
      await api.seed(state);
      await page.goto(path);
      await expect(
        page.getByRole("heading", { level: 1, name: heading }),
      ).toBeVisible();
      await openHelp(page);
      await expectNoSidewaysScroll(page);
    });
  }
});
