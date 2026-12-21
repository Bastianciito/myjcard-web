import { describe, expect, expectTypeOf, it } from "vitest";

import { cn } from "@/lib/utils";
import { variants, type VariantProps } from "@/lib/variants";

const badge = variants("inline-flex px-2", {
  variants: {
    tone: { neutral: "bg-muted", danger: "bg-red-600 text-white" },
    size: { sm: "h-6", md: "h-8" },
  },
  defaultVariants: { tone: "neutral", size: "md" },
});

describe("AC6 shadcn/ui class helpers without unmaintained dependencies", () => {
  it("ac6_cn_joins_and_skips_falsy_values", () => {
    const disabled = false;
    expect(cn("a", undefined, null, disabled && "b", ["c", ["d"]], "")).toBe(
      "a c d",
    );
  });

  it("ac6_cn_lets_the_last_conflicting_tailwind_class_win", () => {
    expect(cn("px-2 h-8", "px-4")).toBe("h-8 px-4");
  });

  it("ac6_variants_apply_defaults", () => {
    expect(badge()).toBe("inline-flex px-2 bg-muted h-8");
  });

  it("ac6_variants_apply_the_selected_values", () => {
    expect(badge({ tone: "danger", size: "sm" })).toBe(
      "inline-flex px-2 bg-red-600 text-white h-6",
    );
  });

  it("ac6_undefined_selection_falls_back_to_the_default", () => {
    expect(badge({ tone: undefined, size: undefined })).toBe(
      "inline-flex px-2 bg-muted h-8",
    );
  });

  it("ac6_null_is_not_a_valid_selection", () => {
    expectTypeOf<null>().not.toExtend<VariantProps<typeof badge>["tone"]>();
  });

  it("ac6_class_name_is_merged_last", () => {
    expect(badge({ size: "sm", className: "h-12 px-6" })).toBe(
      "inline-flex bg-muted h-12 px-6",
    );
  });

  it("ac6_variant_props_expose_the_variant_keys_only", () => {
    expectTypeOf<VariantProps<typeof badge>>().toEqualTypeOf<{
      tone?: "neutral" | "danger";
      size?: "sm" | "md";
    }>();
  });
});
