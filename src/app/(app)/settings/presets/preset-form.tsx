"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { allPresets, type Preset } from "@/lib/api/lists";
import { attempt, type Failure } from "@/lib/api/outcome";
import { failureText } from "@/lib/failures";
import {
  createBody,
  draftOf,
  errorFields,
  FIELDS,
  mergeChanged,
  newDraft,
  readDraft,
  updateBody,
  type Change,
  type Draft,
  type ErrorFields,
  type FieldName,
  type Values,
} from "@/lib/presets/form";
import { messages } from "@/messages/es";

import { fieldId, PresetField } from "./preset-fields";

const { presets: texts } = messages;

type Errors = Partial<Record<FieldName, string>>;

function fieldErrors(fields: ErrorFields): Errors {
  return Object.fromEntries(
    Object.entries(fields).map(([field, { position }]) => {
      const { invalid } = texts.fields[field as FieldName];
      return [
        field,
        position === undefined
          ? invalid
          : `${invalid} ${texts.atPosition(position)}`,
      ];
    }),
  );
}

function shown(value: string | boolean): string {
  if (typeof value === "boolean") {
    return value ? texts.yes : texts.no;
  }
  if (Object.hasOwn(texts.choices, value)) {
    return texts.choices[value as keyof typeof texts.choices];
  }
  return value === "" ? texts.none : value;
}

function Conflict({ changes }: { changes: Change[] }) {
  return (
    <>
      <p>{texts.changedElsewhere}</p>
      {changes.length === 0 && <p>{texts.changedNothingVisible}</p>}
      {changes.map(({ field, before, after, isKept }) => (
        <p key={field}>
          {texts.changedField(
            texts.fields[field].label,
            shown(before),
            shown(after),
          )}
          {isKept && ` ${texts.keptMine}`}
        </p>
      ))}
      <p>{texts.repeat}</p>
    </>
  );
}

export function PresetForm({
  preset,
  onDone,
  onGone,
  onCancel,
}: {
  preset?: Preset;
  onDone: () => void;
  onGone: () => void;
  onCancel: () => void;
}) {
  const [base, setBase] = useState(preset);
  const [draft, setDraft] = useState(() =>
    preset ? draftOf(preset) : newDraft(),
  );
  const latest = useRef(draft);
  const [errors, setErrors] = useState<Errors>({});
  const [changes, setChanges] = useState<Change[]>();
  const [problem, setProblem] = useState<string>();
  const [isSending, setIsSending] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  useEffect(() => {
    const first = FIELDS.find(({ field }) => errors[field]);
    if (first) {
      document.getElementById(fieldId(first.field))?.focus();
    }
  }, [errors]);

  function show(next: Draft) {
    latest.current = next;
    setDraft(next);
  }

  function reject(rejected: Errors) {
    setErrors(rejected);
    setProblem(texts.checkFields);
  }

  async function readAgain(old: Preset) {
    const outcome = await allPresets();
    if (!outcome.ok) {
      setProblem(failureText(outcome.failure));
      return;
    }
    const fresh = outcome.data.find(({ id }) => id === old.id);
    if (fresh === undefined) {
      onGone();
      return;
    }
    const merged = mergeChanged(old, fresh, latest.current);
    show(merged.draft);
    setChanges(merged.changes);
    setBase(fresh);
  }

  async function explain(failure: Failure) {
    if (base && failure.status === 404) {
      onGone();
    } else if (base && failure.status === 412) {
      await readAgain(base);
    } else if (failure.code === "preset_name_taken") {
      reject({ name: failureText(failure) });
    } else {
      const rejected = fieldErrors(errorFields(failure.errors));
      if (Object.keys(rejected).length > 0) {
        reject(rejected);
      } else {
        setProblem(failureText(failure));
      }
    }
  }

  function save(values: Values) {
    if (base === undefined) {
      return attempt(() =>
        apiClient().POST("/api/v1/presets", { body: createBody(values) }),
      );
    }
    const body = updateBody(base, values);
    return body === undefined
      ? undefined
      : attempt(() =>
          apiClient().PATCH("/api/v1/presets/{preset_id}", {
            params: {
              path: { preset_id: base.id },
              header: { "If-Match": `"${base.version}"` },
            },
            body,
          }),
        );
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSending) {
      return;
    }
    const { values, unreadable } = readDraft(draft);
    setProblem(undefined);
    if (values === undefined) {
      reject(
        fieldErrors(Object.fromEntries(unreadable.map((field) => [field, {}]))),
      );
      return;
    }
    setErrors({});
    const request = save(values);
    if (request === undefined) {
      onDone();
      return;
    }
    setIsSending(true);
    const outcome = await request;
    if (outcome.ok) {
      onDone();
      return;
    }
    await explain(outcome.failure);
    setIsSending(false);
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <h2
        ref={heading}
        tabIndex={-1}
        className="text-xl font-semibold break-words"
      >
        {preset ? texts.editTitle(preset.name) : texts.createTitle}
      </h2>
      <p className="text-sm text-muted-foreground">{texts.algorithm}</p>
      <div
        role="status"
        className="flex flex-col gap-1 text-sm font-medium empty:-mb-5"
      >
        {changes && <Conflict changes={changes} />}
      </div>
      {FIELDS.map((definition) => (
        <PresetField
          key={definition.field}
          definition={definition}
          value={draft[definition.field]}
          error={errors[definition.field]}
          onChange={(value) =>
            show({ ...latest.current, [definition.field]: value })
          }
        />
      ))}
      <p role="alert" className="text-sm text-destructive empty:-mt-5">
        {problem}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" aria-disabled={isSending}>
          {isSending ? messages.common.saving : messages.common.save}
        </Button>
        <Button type="button" variant="outline" size="lg" onClick={onCancel}>
          {messages.common.cancel}
        </Button>
      </div>
    </form>
  );
}
