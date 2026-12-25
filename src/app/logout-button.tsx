"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { logOut } from "@/lib/auth";
import { replacePage } from "@/lib/navigation";
import { LOGIN_PATH } from "@/lib/paths";
import { messages } from "@/messages/es";

export function LogoutButton() {
  const [state, setState] = useState<"ready" | "sending" | "failed">("ready");

  async function leave() {
    if (state === "sending") {
      return;
    }
    setState("sending");
    if (await logOut()) {
      replacePage(LOGIN_PATH);
    } else {
      setState("failed");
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
        {state === "sending" ? messages.home.signingOut : messages.home.signOut}
      </Button>
      <p role="alert" className="text-sm text-destructive">
        {state === "failed" ? messages.home.signOutFailed : null}
      </p>
    </div>
  );
}
