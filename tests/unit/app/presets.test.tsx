import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import PresetsPage, { metadata } from "@/app/(app)/settings/presets/page";
import { messages } from "@/messages/es";

import {
  preset,
  sampleState,
  uuid,
  type FakeState,
} from "../../support/fake-api";
import { description } from "../../support/described";
import {
  holdNext,
  pressEscapeBeforeItsEvent,
  refuseNext,
} from "../../support/held";
import { stubApi } from "../../support/stub-api";

const replacePage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/navigation", () => ({ replacePage }));

const { fields } = messages.presets;

let state: FakeState;
let api: ReturnType<typeof stubApi>;

async function open(changes: Partial<FakeState> = {}) {
  state = { ...sampleState(), ...changes };
  api = stubApi(state);
  render(<PresetsPage />);
  await screen.findByRole("list");
}

const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const field = (label: string) =>
  screen.getByLabelText<HTMLInputElement>(label, { exact: true });
const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const save = () => click(messages.common.save);
const listed = () =>
  waitFor(() =>
    expect(
      screen.queryByRole("button", { name: messages.common.save }),
    ).toBeNull(),
  );
const invalid = (label: string) =>
  waitFor(() => expect(field(label).getAttribute("aria-invalid")).toBe("true"));

beforeEach(() => {
  replacePage.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WP-110 AC5 the list of presets", () => {
  it("wp110_ac5_lists_every_preset_with_a_summary", async () => {
    await open({ pageSize: 1 });
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[1]?.textContent).toContain("Intensivo");
    expect(items[1]?.textContent).toContain("Nuevas al día: 40");
    expect(metadata.title).toBe(messages.presets.title);
  });

  it("wp110_ac5_the_default_preset_cannot_be_deleted", async () => {
    await open();
    const [first, second] = screen.getAllByRole("listitem");
    expect(
      within(first as HTMLElement).queryByRole("button", {
        name: "Borrar Predeterminado",
      }),
    ).toBeNull();
    expect(first?.textContent).toContain(messages.presets.defaultStays);
    expect(
      within(second as HTMLElement).getByRole("button", {
        name: "Borrar Intensivo",
      }),
    ).toBeDefined();
  });

  it("wp110_ac5_a_failed_read_can_be_tried_again", async () => {
    state = sampleState();
    api = stubApi(state);
    api.control.isOffline = true;
    render(<PresetsPage />);
    expect(await screen.findByText(messages.presets.failed)).toBeDefined();
    api.control.isOffline = false;
    click(messages.common.retry);
    expect(await screen.findByRole("list")).toBeDefined();
  });
});

describe("WP-110 AC5 create, edit and delete", () => {
  it("wp110_ac5_each_field_explains_its_limits", async () => {
    await open();
    click(messages.presets.create);
    for (const { label, help } of Object.values(fields)) {
      expect(description(field(label))).toBe(help);
    }
    expect(document.body.textContent).not.toMatch(/sm-?2/i);
  });

  it("wp110_ac5_a_new_preset_is_created", async () => {
    await open();
    click(messages.presets.create);
    type(fields.name.label, "Idiomas");
    type(fields.learning_steps.label, "30s 5m");
    fireEvent.click(field(fields.bury_new.label));
    fireEvent.change(field(fields.leech_action.label), {
      target: { value: "suspend" },
    });
    save();
    await listed();
    expect(api.changes()).toEqual([
      expect.objectContaining({
        method: "POST",
        path: "/api/v1/presets",
        body: expect.objectContaining({
          name: "Idiomas",
          options: expect.objectContaining({
            learning_steps: [30, 300],
            bury_new: true,
            leech_action: "suspend",
          }),
        }),
      }),
    ]);
    expect(await screen.findByText("Idiomas")).toBeDefined();
  });

  it("wp110_ac5_editing_sends_only_what_changed", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.reviews_per_day.label, "300");
    save();
    await listed();
    expect(api.changes()).toEqual([
      {
        method: "PATCH",
        path: `/api/v1/presets/${uuid(901)}`,
        ifMatch: '"1"',
        body: { options: { reviews_per_day: 300 } },
      },
    ]);
  });

  it("wp110_ac5_saving_without_changes_sends_nothing", async () => {
    await open();
    click("Editar Intensivo");
    save();
    await listed();
    expect(api.changes()).toEqual([]);
  });

  it("wp110_ac5_cancelling_returns_to_the_list", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.name.label, "otro");
    click(messages.common.cancel);
    await listed();
    expect(api.changes()).toEqual([]);
  });

  it("wp110_ac5_deleting_asks_first", async () => {
    await open();
    click("Borrar Intensivo");
    const dialog = within(screen.getByRole("dialog"));
    expect(api.changes()).toEqual([]);
    fireEvent.click(
      dialog.getByRole("button", { name: messages.common.delete }),
    );
    await waitFor(() => expect(screen.queryByText("Intensivo")).toBeNull());
    expect(state.presets).toHaveLength(1);
  });

  it("wp110_ac5_a_preset_in_use_says_why_it_stays", async () => {
    const used = sampleState();
    Object.assign(used.decks[0] ?? {}, { preset_id: uuid(901) });
    await open(used);
    click("Borrar Intensivo");
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: messages.common.delete,
      }),
    );
    expect(
      await screen.findByText(messages.problems.preset_in_use),
    ).toBeDefined();
  });
});

describe("WP-110 AC5 the errors of the API next to their field", () => {
  it.each([
    ["new_per_day", "10000"],
    ["reviews_per_day", "10000"],
    ["desired_retention", "0,5"],
    ["maximum_interval", "0"],
    ["leech_threshold", "0"],
    ["fsrs_params", "1 2 3"],
  ] as const)("wp110_ac5_a_422_marks_%s", async (name, value) => {
    await open();
    click("Editar Intensivo");
    type(fields[name].label, value);
    save();
    await invalid(fields[name].label);
    expect(description(field(fields[name].label))).toBe(
      `${fields[name].help} ${fields[name].invalid}`,
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(field(fields[name].label)),
    );
  });

  it("wp110_ac5_a_422_on_a_step_says_which_one", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.learning_steps.label, "1m 400d");
    save();
    await invalid(fields.learning_steps.label);
    expect(description(field(fields.learning_steps.label))).toContain(
      messages.presets.atPosition(2),
    );
  });

  it("wp110_ac5_a_taken_name_marks_the_name", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.name.label, "predeterminado");
    save();
    await invalid(fields.name.label);
    expect(description(field(fields.name.label))).toContain(
      messages.problems.preset_name_taken,
    );
  });

  it("wp110_ac5_text_that_cannot_be_sent_is_marked_without_a_request", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.new_per_day.label, "muchas");
    save();
    await invalid(fields.new_per_day.label);
    expect(api.changes()).toEqual([]);
  });

  it("wp110_ac6_a_network_error_is_said_in_spanish_and_keeps_the_form", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.name.label, "Otro");
    api.control.isOffline = true;
    save();
    expect(await screen.findByText(messages.problems.offline)).toBeDefined();
    expect(field(fields.name.label).value).toBe("Otro");
  });
});

describe("WP-110 AC6 a preset changed in another tab", () => {
  function changeElsewhere() {
    const other = state.presets[1];
    if (other !== undefined) {
      other.version = 2;
      other.options = { ...other.options, new_per_day: 5, bury_new: true };
    }
  }

  it("wp110_ac6_a_412_reads_again_shows_what_changed_and_repeats", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.reviews_per_day.label, "300");
    changeElsewhere();
    save();
    const notice = await screen.findByRole("status");
    await waitFor(() =>
      expect(notice.textContent).toContain(messages.presets.changedElsewhere),
    );
    expect(notice.textContent).toContain(
      "Cartas nuevas al día: antes «40», ahora «5».",
    );
    expect(notice.textContent).toContain(
      "Enterrar hermanas nuevas: antes «no», ahora «sí».",
    );
    expect(field(fields.new_per_day.label).value).toBe("5");
    expect(field(fields.reviews_per_day.label).value).toBe("300");
    save();
    await listed();
    expect(api.changes().at(-1)).toMatchObject({
      ifMatch: '"2"',
      body: { options: { reviews_per_day: 300 } },
    });
    expect(state.presets[1]?.options).toMatchObject({
      new_per_day: 5,
      reviews_per_day: 300,
      bury_new: true,
    });
  });

  it("wp110_ac6_a_412_that_cannot_be_read_again_is_said_and_retried", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.name.label, "Otro");
    changeElsewhere();
    const working = globalThis.fetch;
    vi.stubGlobal("fetch", async (request: Request) => {
      const answered = await working(request);
      api.control.isOffline = answered.status === 412;
      return answered;
    });
    save();
    expect(await screen.findByText(messages.problems.offline)).toBeDefined();
    vi.stubGlobal("fetch", working);
    api.control.isOffline = false;
    save();
    expect(
      await screen.findByText(messages.presets.changedElsewhere),
    ).toBeDefined();
  });

  it("wp110_ac6_a_412_of_a_deleted_preset_returns_to_the_list", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.name.label, "Otro");
    state.presets.pop();
    save();
    expect(await screen.findByText(messages.presets.gone)).toBeDefined();
    await listed();
  });

  it("wp110_ac7_a_401_with_a_good_session_keeps_the_text_to_repeat", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.name.label, "Otro");
    refuseNext("PATCH", 401, "unauthorized");
    save();
    expect(
      await screen.findByText(messages.problems.unauthorized),
    ).toBeDefined();
    expect(field(fields.name.label).value).toBe("Otro");
    expect(replacePage).not.toHaveBeenCalled();
    save();
    await listed();
    expect(state.presets[1]?.name).toBe("Otro");
  });

  it.each(["Borrar Intensivo", "Editar Intensivo"])(
    "wp110_ac7_a_late_answer_does_not_close_what_was_opened_later %s",
    async (first) => {
      await open({
        presets: [
          ...sampleState().presets,
          preset({ id: uuid(902), name: "Lento", is_default: false }),
        ],
      });
      const isDelete = first.startsWith("Borrar");
      click(first);
      if (!isDelete) {
        type(fields.name.label, "Primero");
      }
      const held = holdNext(isDelete ? "DELETE" : "PATCH");
      if (isDelete) {
        fireEvent.click(
          within(screen.getByRole("dialog")).getByRole("button", {
            name: messages.common.delete,
          }),
        );
      } else {
        save();
      }
      click(messages.common.cancel);
      click("Editar Lento");
      type(fields.name.label, "Sin guardar");
      await held.release();
      expect(field(fields.name.label).value).toBe("Sin guardar");
    },
  );

  it("wp110_ac7_a_delete_opened_before_the_last_close_event_stays_open", async () => {
    await open();
    click("Borrar Intensivo");
    const lateClose = pressEscapeBeforeItsEvent(screen.getByRole("dialog"));
    click("Borrar Intensivo");
    lateClose();
    expect(screen.getByRole("dialog")).toBeDefined();
  });

  it("wp110_ac7_a_401_leads_to_the_login", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.name.label, "Otro");
    state.isExpired = true;
    save();
    await waitFor(() => expect(replacePage).toHaveBeenCalledWith("/login"));
  });
});

const heading = () =>
  screen.getByRole("heading", { level: 1, name: messages.presets.heading });
const focused = (element: () => Element) =>
  waitFor(() => expect(document.activeElement).toBe(element()));
const deleteButton = () =>
  screen.getByRole("button", { name: "Borrar Intensivo" });
const confirmDelete = () =>
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: messages.common.delete,
    }),
  );

describe("WP-110 AC7 focus returns after the delete dialog", () => {
  it("wp110_ac7_cancel_returns_to_the_delete_button", async () => {
    await open();
    const opener = deleteButton();
    fireEvent.click(opener);
    click(messages.common.cancel);
    await focused(() => opener);
  });

  it("wp110_ac7_after_deleting_the_heading_takes_the_focus", async () => {
    await open();
    fireEvent.click(deleteButton());
    confirmDelete();
    await screen.findByRole("list");
    await focused(heading);
  });

  it("wp110_ac7_leaving_the_editor_focuses_the_heading_of_the_list", async () => {
    await open();
    click("Editar Intensivo");
    click(messages.common.cancel);
    await focused(heading);
  });
});

describe("WP-110 AC5 whole numbers on the screen", () => {
  it.each([
    ["reviews_per_day", "1.000"],
    ["new_per_day", "1,000"],
    ["maximum_interval", "10.000"],
    ["leech_threshold", "20.5"],
  ] as const)(
    "wp110_ac5_%s_with_%s_is_marked_and_not_sent",
    async (name, value) => {
      await open();
      click("Editar Intensivo");
      type(fields[name].label, value);
      save();
      await invalid(fields[name].label);
      expect(field(fields[name].label).value).toBe(value);
      expect(api.changes()).toEqual([]);
    },
  );
});

describe("WP-110 AC5 the guards of the presets", () => {
  it("wp110_ac5_a_second_save_sends_nothing_more", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.name.label, "Otro");
    const held = holdNext("PATCH");
    save();
    click(messages.common.saving);
    await held.release();
    expect(api.changes()).toHaveLength(1);
  });

  it("wp110_ac5_a_second_delete_sends_nothing_more", async () => {
    await open();
    fireEvent.click(deleteButton());
    const held = holdNext("DELETE");
    confirmDelete();
    click(messages.common.deleting);
    await held.release();
    expect(api.changes()).toHaveLength(1);
  });

  it("wp110_ac6_text_typed_while_a_412_is_read_is_kept", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.reviews_per_day.label, "300");
    Object.assign(state.presets[1] ?? {}, { version: 2 });
    const held = holdNext("GET", "/presets");
    save();
    await waitFor(() => expect(api.changes()).toHaveLength(1));
    type(fields.name.label, "Escrito después");
    await held.release();
    await screen.findByText(messages.presets.changedElsewhere);
    expect(field(fields.name.label).value).toBe("Escrito después");
  });

  it("wp110_ac6_a_preset_gone_after_a_412_returns_to_the_list", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.name.label, "Otro");
    refuseNext("PATCH", 412, "precondition_failed");
    state.presets.pop();
    save();
    expect(await screen.findByText(messages.presets.gone)).toBeDefined();
    await listed();
    click("Editar Predeterminado");
    expect(screen.queryByText(messages.presets.gone)).toBeNull();
  });

  it("wp110_ac5_deleting_a_preset_that_is_gone_just_reads_again", async () => {
    await open();
    fireEvent.click(deleteButton());
    state.presets.pop();
    confirmDelete();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() =>
      expect(screen.getAllByRole("listitem")).toHaveLength(1),
    );
    expect(screen.queryByText(messages.problems.preset_not_found)).toBeNull();
  });

  it("wp110_ac5_a_late_success_reads_the_list_again", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.name.label, "Tarde");
    const held = holdNext("PATCH");
    save();
    click(messages.common.cancel);
    await screen.findByRole("list");
    await held.release();
    expect(
      await screen.findByRole("heading", { level: 2, name: "Tarde" }),
    ).toBeDefined();
  });

  it("wp110_ac6_old_errors_leave_when_saving_again", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.new_per_day.label, "muchas");
    save();
    await invalid(fields.new_per_day.label);
    type(fields.new_per_day.label, "5");
    const held = holdNext("PATCH");
    save();
    expect(screen.queryByText(messages.presets.checkFields)).toBeNull();
    expect(field(fields.new_per_day.label).getAttribute("aria-invalid")).toBe(
      "false",
    );
    await held.release();
    await listed();
  });
});

describe("WP-110 AC7 the session changes to another user", () => {
  it("wp110_ac7_unsaved_text_is_never_sent_as_berta", async () => {
    await open();
    click("Editar Intensivo");
    type(fields.name.label, "Texto de Ana");
    state.user = { id: uuid(998), username: "berta" };
    refuseNext("PATCH", 401, "unauthorized");
    save();
    await waitFor(() => expect(replacePage).toHaveBeenCalledWith("/login"));
    expect(api.changes()).toEqual([]);
    expect(state.presets[1]?.name).toBe("Intensivo");
  });
});
