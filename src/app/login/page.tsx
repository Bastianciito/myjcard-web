import type { Metadata } from "next";

import { messages } from "@/messages/es";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: messages.login.title };

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { sent } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">
        {messages.login.heading}
      </h1>
      <noscript>
        <p className="text-destructive">{messages.login.needsJavaScript}</p>
      </noscript>
      <LoginForm wasSentEarly={sent === "early"} />
    </main>
  );
}
