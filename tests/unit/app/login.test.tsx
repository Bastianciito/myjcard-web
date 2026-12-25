import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ErrorPage from "@/app/error";
import LoginPage, { metadata } from "@/app/login/page";
import { LogoutButton } from "@/app/logout-button";
import type { LoginOutcome } from "@/lib/auth";
import { messages } from "@/messages/es";

const { replacePage, logIn, logOut } = vi.hoisted(() => ({
  replacePage: vi.fn(),
  logIn: vi.fn<(credentials: object) => Promise<LoginOutcome>>(),
  logOut: vi.fn<() => Promise<boolean>>(),
}));
vi.mock("@/lib/navigation", () => ({ replacePage }));
vi.mock("@/lib/auth", () => ({ logIn, logOut }));

const username = () =>
  screen.getByLabelText<HTMLInputElement>(messages.login.username);
const password = () =>
  screen.getByLabelText<HTMLInputElement>(messages.login.password);

function submit() {
  fireEvent.change(username(), { target: { value: "ana" } });
  fireEvent.change(password(), { target: { value: " clave larga " } });
  fireEvent.submit(username().form as HTMLFormElement);
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("WP-008 the login page", () => {
  it("wp008_a_submit_without_javascript_never_puts_the_password_in_the_url", () => {
    const page = new DOMParser().parseFromString(
      renderToStaticMarkup(<LoginPage />),
      "text/html",
    );
    const form = page.querySelector("form");
    expect(form?.getAttribute("method")).toBe("post");
    expect(form?.getAttribute("action")).toBe("/login");
    expect(page.querySelector("noscript")?.innerHTML).toContain(
      messages.login.needsJavaScript,
    );
  });

  it("wp008_password_managers_recognise_the_fields", () => {
    render(<LoginPage />);
    expect(username().autocomplete).toBe("username");
    expect(username().name).toBe("username");
    expect(password().autocomplete).toBe("current-password");
    expect(password().type).toBe("password");
    expect(password().maxLength).toBe(-1);
    expect(metadata.title).toBe(messages.login.title);
  });

  it("wp008_a_right_password_leads_home", async () => {
    logIn.mockResolvedValue("accepted");
    render(<LoginPage />);
    submit();
    await waitFor(() => expect(replacePage.mock.calls).toEqual([["/"]]));
    expect(logIn.mock.calls).toEqual([
      [{ username: "ana", password: " clave larga " }],
    ]);
  });

  it("wp008_a_second_submit_waits_for_the_first", async () => {
    let answer: (outcome: LoginOutcome) => void = () => {};
    logIn.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    render(<LoginPage />);
    submit();
    submit();
    const button = screen.getByRole("button", {
      name: messages.login.submitting,
    });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(logIn).toHaveBeenCalledOnce();
    answer("unavailable");
    await screen.findByText(messages.login.unavailable);
    expect(screen.getByRole("button", { name: messages.login.submit })).toBe(
      button,
    );
  });

  it.each<[LoginOutcome, string, boolean]>([
    ["wrong_credentials", "El usuario o la contraseña no son correctos.", true],
    ["invalid_input", messages.login.invalidInput, true],
    ["rejected_origin", messages.login.rejectedOrigin, false],
    ["unavailable", messages.login.unavailable, false],
    [
      { retryAfterSeconds: 60 },
      "Demasiados intentos. Vuelve a probar en 1 minuto.",
      false,
    ],
    [
      { retryAfterSeconds: 61 },
      "Demasiados intentos. Vuelve a probar en 2 minutos.",
      false,
    ],
    [
      { retryAfterSeconds: 30 },
      "Demasiados intentos. Vuelve a probar en 30 segundos.",
      false,
    ],
    [
      { retryAfterSeconds: undefined },
      "Demasiados intentos. Espera unos minutos y vuelve a probar.",
      false,
    ],
  ])(
    "wp008_a_refusal_is_explained_and_clears_nothing %j",
    async (outcome, text, isFieldWrong) => {
      logIn.mockResolvedValue(outcome);
      render(<LoginPage />);
      submit();
      await waitFor(() =>
        expect(screen.getByRole("alert").textContent).toBe(text),
      );
      expect(username().value).toBe("ana");
      expect(password().value).toBe(" clave larga ");
      expect(password().getAttribute("aria-invalid")).toBe(
        String(isFieldWrong),
      );
      expect(password().getAttribute("aria-describedby")).toBe(
        isFieldWrong ? screen.getByRole("alert").id : null,
      );
      expect(replacePage).not.toHaveBeenCalled();
    },
  );
});

describe("WP-008 the way out", () => {
  const signOut = () => screen.getByRole("button");

  it("wp008_logging_out_leads_to_login", async () => {
    logOut.mockResolvedValue(true);
    render(<LogoutButton />);
    fireEvent.click(signOut());
    fireEvent.click(signOut());
    await waitFor(() => expect(replacePage.mock.calls).toEqual([["/login"]]));
    expect(logOut).toHaveBeenCalledOnce();
  });

  it("wp008_a_failed_logout_stays_and_says_so", async () => {
    logOut.mockResolvedValue(false);
    render(<LogoutButton />);
    fireEvent.click(signOut());
    await screen.findByText(messages.home.signOutFailed);
    expect(replacePage).not.toHaveBeenCalled();
    expect(signOut().textContent).toBe(messages.home.signOut);
  });

  it("wp008_the_error_page_is_in_spanish_and_can_be_retried", () => {
    render(<ErrorPage />);
    expect(screen.getByText(messages.error.lead)).toBeDefined();
    fireEvent.click(screen.getByRole("button"));
    expect(replacePage.mock.calls).toEqual([[window.location.href]]);
  });
});
