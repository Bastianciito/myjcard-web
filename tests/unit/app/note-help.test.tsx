import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import NewNotePage from "@/app/(app)/notes/new/page";
import { messages } from "@/messages/es";

import { notesState } from "../../support/note-pages";
import { stubApi } from "../../support/stub-api";

vi.mock("@/lib/navigation", () => ({ replacePage: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  redirect: vi.fn(),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WP-111 AC7 the help of the editor", () => {
  it.each([
    "**texto**",
    "*texto*",
    "- texto",
    "{漢字|かんじ}",
    "{{c1::texto}}",
    "{{c1::texto::pista}}",
    "![descripción](media:<id>)",
    "[audio](media:<id>)",
    "C:\\*.txt se ve C:*.txt",
    "el último «::» empieza la pista",
    "Dentro de la pista de un hueco, de una lectura o de la descripción de una imagen, las marcas se ven tal como se escriben",
  ])("wp111_ac7_explains %s", async (text) => {
    stubApi(notesState());
    render(await NewNotePage());
    expect(
      screen.getByText(messages.note.help.title).parentElement?.textContent,
    ).toContain(text);
  });
});
