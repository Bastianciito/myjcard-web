import { Textarea } from "@/components/ui/textarea";
import type { Values } from "@/lib/notes/draft";
import type { NoteErrors } from "@/lib/notes/errors";
import { messages } from "@/messages/es";

const TAGS_ID = "note-tags";

export const fieldId = (position: number) => `note-field-${position}`;

function Problem({ id, text }: { id: string; text?: string }) {
  return (
    text && (
      <p id={id} className="text-sm text-destructive">
        {text}
      </p>
    )
  );
}

export function NoteFields({
  names,
  values,
  tags,
  errors,
  onField,
  onTags,
}: {
  names: string[];
  values: Values;
  tags: string;
  errors: NoteErrors;
  onField: (name: string, value: string) => void;
  onTags: (value: string) => void;
}) {
  return (
    <>
      {names.map((name, position) => {
        const id = fieldId(position);
        const error = errors.fields.get(name);
        return (
          <div key={name} className="flex flex-col gap-2">
            <label htmlFor={id} className="text-sm font-medium break-words">
              {name}
            </label>
            <Textarea
              id={id}
              dir="auto"
              value={values.get(name) ?? ""}
              onChange={(event) => onField(name, event.target.value)}
              aria-invalid={error !== undefined}
              aria-describedby={error && `${id}-error`}
            />
            <Problem id={`${id}-error`} text={error} />
          </div>
        );
      })}
      <div className="flex flex-col gap-2">
        <label htmlFor={TAGS_ID} className="text-sm font-medium">
          {messages.note.tags}
        </label>
        <Textarea
          id={TAGS_ID}
          className="min-h-10"
          rows={1}
          autoCapitalize="none"
          value={tags}
          onChange={(event) => onTags(event.target.value)}
          aria-invalid={errors.tags !== undefined}
          aria-describedby={
            errors.tags ? `${TAGS_ID}-help ${TAGS_ID}-error` : `${TAGS_ID}-help`
          }
        />
        <p id={`${TAGS_ID}-help`} className="text-sm text-muted-foreground">
          {messages.note.tagsHelp}
        </p>
        <Problem id={`${TAGS_ID}-error`} text={errors.tags} />
      </div>
    </>
  );
}
