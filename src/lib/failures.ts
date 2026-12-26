import type { Failure } from "@/lib/api/outcome";
import { messages } from "@/messages/es";

const { problems } = messages;

export function failureText({ status, code }: Failure): string {
  if (Object.hasOwn(problems, code)) {
    return problems[code as keyof typeof problems];
  }
  if (status === 401) {
    return problems.unauthorized;
  }
  return status >= 500 ? problems.server : problems.other;
}
