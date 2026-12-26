"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { logOut, type LogoutOutcome } from "@/lib/auth";
import { replacePage } from "@/lib/navigation";
import { LOGIN_PATH } from "@/lib/paths";
import { messages } from "@/messages/es";

export function LogoutButton() {
  const [state, setState] = useState<LogoutOutcome | "sending">();

  async function leave() {
    if (state === "sending") {
      return;
    }
    setState("sending");
    const outcome = await logOut();
    if (outcome === "done") {
      replacePage(LOGIN_PATH);
    } else {
      setState(outcome);
    }
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <Button
        variant="outline"
        size="lg"
        aria-disabled={state === "sending"}
        onClick={leave}
      >
        {state === "sending"
          ? messages.session.signingOut
          : messages.session.signOut}
      </Button>
      <p role="alert" className="text-sm text-destructive empty:-mt-3">
        {state === "kept" && messages.session.signOutKept}
        {state === "refused" && messages.session.signOutRefused}
        {state === "unavailable" && messages.session.signOutFailed}
      </p>
    </div>
  );
}
