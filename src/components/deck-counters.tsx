import type { components } from "@/lib/api/schema";
import { messages } from "@/messages/es";

const COUNTERS = ["new", "learning", "review"] as const;

export function DeckCounters({
  counts,
}: {
  counts: components["schemas"]["DeckStats"];
}) {
  return (
    <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {COUNTERS.map((name) => (
        <div key={name} className="flex gap-1.5">
          <dt className="text-muted-foreground">{messages.counters[name]}</dt>
          <dd className="font-semibold tabular-nums">{counts[name]}</dd>
        </div>
      ))}
    </dl>
  );
}
