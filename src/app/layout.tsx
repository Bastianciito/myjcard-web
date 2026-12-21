import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { messages } from "@/messages/es";

import "./globals.css";

export const metadata: Metadata = {
  title: messages.app.title,
  description: messages.app.description,
};

export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  await connection();
  return (
    <html lang="es">
      <body className="min-h-dvh bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
