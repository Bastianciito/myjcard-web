import Link from "next/link";

import { DeckCounters } from "@/components/deck-counters";
import { Button } from "@/components/ui/button";
import type { Deck } from "@/lib/api/lists";
import type { components } from "@/lib/api/schema";
import type { DeckNode } from "@/lib/decks/tree";
import { deckPagePath } from "@/lib/paths";
import { messages } from "@/messages/es";

export type DeckAction =
  | { kind: "create"; deck?: Deck }
  | { kind: "rename" | "move" | "delete"; deck: Deck };

export const deckLinkId = (id: string) => `deck-${id}`;

const ACTIONS = [
  { kind: "create", label: messages.decks.addSubdeck },
  { kind: "rename", label: messages.decks.rename },
  { kind: "move", label: messages.decks.move },
  { kind: "delete", label: messages.common.delete },
] as const;

export function DeckBranch({
  nodes,
  counts,
  onAction,
}: {
  nodes: DeckNode[];
  counts: Map<string, components["schemas"]["DeckStats"]>;
  onAction: (action: DeckAction, opener: HTMLElement) => void;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {nodes.map(({ deck, children }) => {
        const counted = counts.get(deck.id);
        return (
          <li key={deck.id} className="flex flex-col gap-2">
            <div
              role="group"
              aria-label={deck.name}
              className="flex flex-col gap-2 rounded-md border p-3"
            >
              <Link
                id={deckLinkId(deck.id)}
                href={deckPagePath(deck.id)}
                className="text-lg font-medium break-words underline-offset-4 hover:underline"
              >
                {deck.name}
              </Link>
              {counted && <DeckCounters counts={counted} />}
              <details name="deck-actions">
                <summary
                  aria-label={messages.decks.actionsOf(deck.name)}
                  className="w-fit cursor-pointer rounded-md py-1 text-sm underline underline-offset-4"
                >
                  {messages.decks.actions}
                </summary>
                <div className="flex flex-wrap gap-2 pt-2">
                  {ACTIONS.map(({ kind, label }) => (
                    <Button
                      key={kind}
                      variant="outline"
                      size="sm"
                      onClick={(event) =>
                        onAction({ kind, deck }, event.currentTarget)
                      }
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </details>
            </div>
            {children.length > 0 && (
              <div className="border-l pl-3">
                <DeckBranch
                  nodes={children}
                  counts={counts}
                  onAction={onAction}
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
