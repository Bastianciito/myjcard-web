"use client";

import { useState, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { logIn, type LoginOutcome } from "@/lib/auth";
import { replacePage } from "@/lib/navigation";
import { HOME_PATH, LOGIN_PATH } from "@/lib/paths";
import { messages } from "@/messages/es";

const PROBLEM_ID = "login-problem";

const PROBLEMS = {
  wrong_credentials: messages.login.wrongCredentials,
  rejected_origin: messages.login.rejectedOrigin,
  invalid_input: messages.login.invalidInput,
  unavailable: messages.login.unavailable,
  sent_early: messages.login.sentTooEarly,
};

type FailedLogin = Exclude<LoginOutcome, "accepted"> | "sent_early";

function problemText(outcome: FailedLogin): string {
  return typeof outcome === "string"
    ? PROBLEMS[outcome]
    : messages.login.tooManyAttempts(outcome.retryAfterSeconds);
}

export function LoginForm({ wasSentEarly }: { wasSentEarly: boolean }) {
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<FailedLogin | undefined>(
    wasSentEarly ? "sent_early" : undefined,
  );
  const isWrong =
    problem === "wrong_credentials" || problem === "invalid_input";
  const fieldState = {
    required: true,
    "aria-invalid": isWrong,
    "aria-describedby": isWrong ? PROBLEM_ID : undefined,
  };

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSending) {
      return;
    }
    const form = new FormData(event.currentTarget);
    setIsSending(true);
    setProblem(undefined);
    const outcome = await logIn({
      username: String(form.get("username")),
      password: String(form.get("password")),
    });
    if (outcome === "accepted") {
      replacePage(HOME_PATH);
      return;
    }
    setProblem(outcome);
    setIsSending(false);
  }

  return (
    <form
      method="post"
      action={LOGIN_PATH}
      onSubmit={submit}
      className="flex flex-col gap-5"
    >
      <div className="flex flex-col gap-2">
        <label htmlFor="username" className="text-sm font-medium">
          {messages.login.username}
        </label>
        <Input
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          {...fieldState}
        />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="password" className="text-sm font-medium">
          {messages.login.password}
        </label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          {...fieldState}
        />
      </div>
      <p id={PROBLEM_ID} role="alert" className="text-sm text-destructive">
        {problem === undefined ? null : problemText(problem)}
      </p>
      <Button type="submit" size="lg" aria-disabled={isSending}>
        {isSending ? messages.login.submitting : messages.login.submit}
      </Button>
    </form>
  );
}
