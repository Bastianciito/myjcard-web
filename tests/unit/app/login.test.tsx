import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ErrorPage from "@/app/error";
import LoginPage, { metadata } from "@/app/login/page";
import { LogoutButton } from "@/app/logout-button";
import type { LoginOutcome, LogoutOutcome } from "@/lib/auth";
import { messages } from "@/messages/es";

const { replacePage, reloadPage, logIn, logOut } = vi.hoisted(() => ({
  replacePage: vi.fn(),
  reloadPage: vi.fn(),
  logIn: vi.fn<(credentials: object) => Promise<LoginOutcome>>(),
  logOut: vi.fn<() => Promise<LogoutOutcome>>(),
}));
vi.mock("@/lib/navigation", () => ({ replacePage, reloadPage }));
vi.mock("@/lib/auth", () => ({ logIn, logOut }));

function loginPage(searchParams: Record<string, string> = {}) {
  return LoginPage({ searchParams: Promise.resolve(searchParams) });
}

const username = () =>
  screen.getByLabelText<HTMLInputElement>(messages.login.username);
const password = () =>
  screen.getByLabelText<HTMLInputElement>(messages.login.password);

function submit() {
  fireEvent.change(username(), { target: { value: "ana" } });
  fireEvent.change(password(), { target: { value: " clave larga " } });
  return fireEvent.submit(username().form as HTMLFormElement);
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("WP-008 the login page", () => {
  it("wp008_a_submit_without_javascript_never_puts_the_password_in_the_url", async () => {
    const page = new DOMParser().parseFromString(
      renderToStaticMarkup(await loginPage()),
      "text/html",
    );
    const form = page.querySelector("form");
    expect(form?.getAttribute("method")).toBe("post");
    expect(form?.getAttribute("action")).toBe("/login");
    expect(page.querySelector("noscript")?.innerHTML).toContain(
      messages.login.needsJavaScript,
    );
  });

  it("wp008_password_managers_recognise_the_fields", async () => {
    render(await loginPage());
    expect(username().autocomplete).toBe("username");
    expect(username().name).toBe("username");
    expect(password().autocomplete).toBe("current-password");
    expect(password().type).toBe("password");
    expect([username().required, password().required]).toEqual([true, true]);
    expect(password().maxLength).toBe(-1);
    expect(screen.getByRole("alert").textContent).toBe("");
    expect(metadata.title).toBe(messages.login.title);
  });

  it("wp008_a_right_password_leads_home", async () => {
    logIn.mockResolvedValue("accepted");
    render(await loginPage());
    submit();
    await waitFor(() => expect(replacePage.mock.calls).toEqual([["/"]]));
    expect(logIn.mock.calls).toEqual([
      [{ username: "ana", password: " clave larga " }],
    ]);
  });

  it("wp008_the_browser_never_sends_the_form_itself", async () => {
    logIn.mockReturnValue(new Promise(() => {}));
    render(await loginPage());
    const isSentByTheBrowser = submit();
    expect(isSentByTheBrowser).toBe(false);
    expect(submit()).toBe(false);
  });

  it("wp008_the_form_waits_while_the_home_page_loads", async () => {
    logIn.mockResolvedValue("accepted");
    render(await loginPage());
    submit();
    await waitFor(() => expect(replacePage).toHaveBeenCalled());
    submit();
    expect(logIn).toHaveBeenCalledOnce();
    expect(screen.getByText(messages.login.submitting)).toBeDefined();
  });

  it("wp008_a_new_submit_clears_the_old_message", async () => {
    logIn.mockResolvedValueOnce("wrong_credentials");
    logIn.mockReturnValue(new Promise(() => {}));
    render(await loginPage());
    submit();
    await screen.findByText(messages.login.wrongCredentials);
    submit();
    expect(screen.getByRole("alert").textContent).toBe("");
  });

  it("wp008_a_form_sent_before_react_loads_is_explained", async () => {
    render(await loginPage({ sent: "early" }));
    expect(screen.getByRole("alert").textContent).toBe(
      messages.login.sentTooEarly,
    );
  });

  it("wp008_a_second_submit_waits_for_the_first", async () => {
    let answer: (outcome: LoginOutcome) => void = () => {};
    logIn.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    render(await loginPage());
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
      render(await loginPage());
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
    logOut.mockResolvedValue("done");
    render(<LogoutButton />);
    fireEvent.click(signOut());
    fireEvent.click(signOut());
    await waitFor(() => expect(replacePage.mock.calls).toEqual([["/login"]]));
    expect(logOut).toHaveBeenCalledOnce();
  });

  it.each<[LogoutOutcome, string]>([
    ["refused", messages.session.signOutRefused],
    ["unavailable", messages.session.signOutFailed],
    ["kept", messages.session.signOutKept],
  ])("wp008_a_failed_logout_stays_and_says_why %s", async (outcome, text) => {
    logOut.mockResolvedValue(outcome);
    render(<LogoutButton />);
    fireEvent.click(signOut());
    await screen.findByText(text);
    expect(replacePage).not.toHaveBeenCalled();
    expect(signOut().textContent).toBe(messages.session.signOut);
  });

  it("wp008_the_error_page_is_in_spanish_and_can_be_retried", () => {
    render(<ErrorPage />);
    expect(screen.getByText(messages.error.lead)).toBeDefined();
    fireEvent.click(screen.getByRole("button"));
    expect(reloadPage).toHaveBeenCalledOnce();
  });
});
