import { messages } from "@/messages/es";

const { searchHelp } = messages.notes;

export function SearchHelp() {
  return (
    <details className="rounded-md border p-3">
      <summary className="cursor-pointer text-sm font-medium">
        {searchHelp.title}
      </summary>
      <div className="flex flex-col gap-3 pt-3 text-sm">
        <p>{searchHelp.lead}</p>
        <dl className="flex flex-col gap-2">
          {searchHelp.rows.map(([written, finds]) => (
            <div key={written} className="flex flex-col">
              <dt>
                <code className="break-all">{written}</code>
              </dt>
              <dd className="text-muted-foreground">{finds}</dd>
            </div>
          ))}
        </dl>
        <p>{searchHelp.limits}</p>
      </div>
    </details>
  );
}
