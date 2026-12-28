"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { DECKS_PATH, NOTES_PATH, PRESETS_PATH } from "@/lib/paths";
import { messages } from "@/messages/es";

const LINKS = [
  { href: DECKS_PATH, label: messages.nav.decks },
  { href: NOTES_PATH, label: messages.nav.notes },
  { href: PRESETS_PATH, label: messages.nav.presets },
];

export function AppNav() {
  const pathname = usePathname();
  return (
    <nav aria-label={messages.nav.label} className="flex gap-1">
      {LINKS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname.startsWith(href) ? "page" : undefined}
          className="rounded-md px-3 py-2 text-sm font-medium hover:bg-accent aria-[current=page]:bg-accent aria-[current=page]:underline"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
