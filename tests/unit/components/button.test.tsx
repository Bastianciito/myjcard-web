import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button, buttonVariants } from "@/components/ui/button";

describe("AC6 shadcn/ui Button on Tailwind v4", () => {
  it("ac6_renders_a_native_button_with_default_variant_classes", () => {
    render(<Button>Guardar</Button>);
    const button = screen.getByRole("button", { name: "Guardar" });
    expect(button.tagName).toBe("BUTTON");
    expect(button.dataset.slot).toBe("button");
    expect(button.className).toContain("bg-primary");
    expect(button.className).toContain("h-9");
  });

  it("ac6_as_child_renders_the_child_element_with_button_styles", () => {
    render(
      <Button asChild variant="outline" size="lg">
        <a href="/login">Entrar</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Entrar" });
    expect(link.tagName).toBe("A");
    expect(link.className).toContain("border");
    expect(link.className).toContain("h-10");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("ac6_class_name_overrides_conflicting_tailwind_classes", () => {
    render(
      <Button size="sm" className="h-12">
        Guardar
      </Button>,
    );
    const { className } = screen.getByRole("button", { name: "Guardar" });
    expect(className).toContain("h-12");
    expect(className).not.toMatch(/\bh-8\b/);
  });

  it("ac6_ghost_variant_has_no_background_by_default", () => {
    expect(buttonVariants({ variant: "ghost" })).not.toContain("bg-primary");
  });
});
