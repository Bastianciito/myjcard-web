import type { FieldError, Failure } from "@/lib/api/outcome";
import { failureText } from "@/lib/failures";
import { messages } from "@/messages/es";

const { note: texts } = messages;

export type NoteErrors = {
  fields: ReadonlyMap<string, string>;
  tags?: string;
  general?: string;
};

export const NO_ERRORS: NoteErrors = { fields: new Map() };

function fieldErrors(errors: FieldError[]): Map<string, string> {
  return new Map(
    errors.flatMap(({ loc, type }) => {
      const name = loc[1] === "fields" ? loc[2] : undefined;
      if (typeof name !== "string") {
        return [];
      }
      const isLong = type === "field_too_long" || type === "string_too_long";
      return [[name, isLong ? texts.fieldTooLong : texts.fieldInvalid]];
    }),
  );
}

function tagError(
  { code, errors }: Failure,
  sentTags: string[],
): string | undefined {
  if (code === "too_many_tags") {
    return texts.tooManyTags;
  }
  const found = errors.find(({ loc }) => loc[1] === "tags");
  if (found === undefined) {
    return undefined;
  }
  const position = found.loc[2];
  return texts.tagInvalid(
    typeof position === "number" ? (sentTags[position] ?? "") : "",
  );
}

export function noteErrors(
  failure: Failure,
  firstField: string | undefined,
  sentTags: string[],
): NoteErrors {
  const fields = fieldErrors(failure.errors);
  if (failure.code === "duplicate_note" && firstField !== undefined) {
    fields.set(firstField, texts.duplicate);
  }
  const tags = tagError(failure, sentTags);
  const isLocated = fields.size > 0 || tags !== undefined;
  return {
    fields,
    tags,
    general: isLocated ? texts.checkFields : failureText(failure),
  };
}
