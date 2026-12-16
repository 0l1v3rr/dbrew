import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Engine } from "@/bindings.gen.ts";
import { EngineIcon } from "@/components/engine-icon.tsx";

describe("EngineIcon", () => {
  afterEach(() => {
    document.documentElement.classList.remove("dark");
  });

  it.each<[Engine, string]>([
    ["postgres", "PostgreSQL"],
    ["mysql", "MySQL"],
    ["sqlite", "SQLite"],
    ["redis", "Redis"],
  ])("labels the %s logo for screen readers", (engine, label) => {
    render(<EngineIcon engine={engine} />);

    expect(screen.getByRole("img", { name: label })).toBeInTheDocument();
  });

  it("switches MySQL to its lighter logo in dark mode", () => {
    document.documentElement.classList.add("dark");

    render(<EngineIcon engine="mysql" />);
    const src = screen.getByRole("img", { name: "MySQL" }).getAttribute("src") ?? "";

    expect(decodeURIComponent(src)).toContain("#4FA3D1");
  });
});
