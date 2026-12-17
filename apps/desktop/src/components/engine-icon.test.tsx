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
    ["mariadb", "MariaDB"],
    ["sqlite", "SQLite"],
    ["redis", "Redis"],
  ])("labels the %s logo for screen readers", (engine, label) => {
    render(<EngineIcon engine={engine} />);

    expect(screen.getByRole("img", { name: label })).toBeInTheDocument();
  });

  it.each<[Engine, string, string]>([
    ["mysql", "MySQL", "#4FA3D1"],
    ["mariadb", "MariaDB", "#4FA6BD"],
  ])("switches %s to its lighter logo in dark mode", (engine, label, color) => {
    document.documentElement.classList.add("dark");

    render(<EngineIcon engine={engine} />);
    const src = screen.getByRole("img", { name: label }).getAttribute("src") ?? "";

    expect(decodeURIComponent(src)).toContain(color);
  });
});
