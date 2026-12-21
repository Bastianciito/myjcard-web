import { cn } from "@/lib/utils";

type VariantDefinitions = Record<string, Record<string, string>>;

type VariantSelection<Definitions extends VariantDefinitions> = {
  -readonly [Name in keyof Definitions]?: keyof Definitions[Name] | null;
};

type VariantOptions<Definitions extends VariantDefinitions> = {
  variants: Definitions;
  defaultVariants: { [Name in keyof Definitions]: keyof Definitions[Name] };
};

type VariantInput<Definitions extends VariantDefinitions> =
  VariantSelection<Definitions> & {
    className?: string;
  };

export type VariantProps<Builder> = Builder extends (
  input?: VariantInput<infer Definitions>,
) => string
  ? VariantSelection<Definitions>
  : never;

export function variants<const Definitions extends VariantDefinitions>(
  base: string,
  { variants: definitions, defaultVariants }: VariantOptions<Definitions>,
): (input?: VariantInput<Definitions>) => string {
  const names = Object.keys(definitions) as (keyof Definitions)[];
  return (input = {}) =>
    cn(
      base,
      names.map((name) => {
        const selected = input[name] ?? defaultVariants[name];
        return definitions[name]?.[selected as string];
      }),
      input.className,
    );
}
