import type { ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { CHOICES, FIELDS, type FieldName } from "@/lib/presets/form";
import { messages } from "@/messages/es";

const { fields, choices } = messages.presets;

export const fieldId = (field: FieldName) => `preset-${field}`;

type Definition = (typeof FIELDS)[number];

export function PresetField({
  definition: { field, kind },
  value,
  error,
  onChange,
}: {
  definition: Definition;
  value: string | boolean;
  error?: string;
  onChange: (value: string | boolean) => void;
}) {
  const id = fieldId(field);
  const { label, help } = fields[field];
  const shared = {
    id,
    "aria-invalid": error !== undefined,
    "aria-describedby": error ? `${id}-help ${id}-error` : `${id}-help`,
  };
  const text = {
    ...shared,
    value: String(value),
    autoComplete: "off",
    onChange: (event: { target: { value: string } }) =>
      onChange(event.target.value),
  };
  let control: ReactNode;
  if (kind === "flag") {
    control = (
      <input
        {...shared}
        type="checkbox"
        className="size-5 accent-primary"
        checked={value === true}
        onChange={(event) => onChange(event.target.checked)}
      />
    );
  } else if (kind === "choice") {
    control = (
      <Select {...text}>
        {CHOICES[field].map((choice) => (
          <option key={choice} value={choice}>
            {choices[choice]}
          </option>
        ))}
      </Select>
    );
  } else if (kind === "weights") {
    control = (
      <textarea
        {...text}
        rows={4}
        spellCheck={false}
        className="w-full rounded-md border border-input bg-background p-3 font-mono text-base shadow-xs outline-none focus-visible:border-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive"
      />
    );
  } else {
    control = (
      <Input {...text} inputMode={kind === "integer" ? "numeric" : undefined} />
    );
  }
  return (
    <div
      className={
        kind === "flag"
          ? "grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1"
          : "flex flex-col gap-2"
      }
    >
      {kind === "flag" && control}
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {kind !== "flag" && control}
      <p
        id={`${id}-help`}
        className="col-start-2 text-sm text-muted-foreground"
      >
        {help}
      </p>
      {error && (
        <p id={`${id}-error`} className="col-start-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
