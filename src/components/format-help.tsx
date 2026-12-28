import { messages } from "@/messages/es";

const { help } = messages.note;

export function FormatHelp() {
  return (
    <details className="w-full rounded-md border p-3">
      <summary className="cursor-pointer text-sm font-medium">
        {help.title}
      </summary>
      <div className="flex flex-col gap-3 pt-3 text-sm">
        <p>{help.lead}</p>
        <table className="w-full table-fixed text-left">
          <thead>
            <tr>
              <th scope="col" className="w-1/2 py-1 pr-2">
                {help.write}
              </th>
              <th scope="col" className="py-1">
                {help.see}
              </th>
            </tr>
          </thead>
          <tbody>
            {help.rows.map(([written, seen]) => (
              <tr key={written} className="border-t align-top">
                <td className="py-1 pr-2">
                  <code className="break-all">{written}</code>
                </td>
                <td className="py-1 break-words">{seen}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="break-words">{help.plainMarks}</p>
        <p className="break-words">{help.backslash}</p>
        <p>{help.clozeHint}</p>
      </div>
    </details>
  );
}
