import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Engine } from "@/bindings.gen.ts";
import { EngineIcon } from "@/components/engine-icon.tsx";

describe("EngineIcon", () => {
  it.each<[Engine, string]>([
    ["postgres", "PostgreSQL"],
    ["mysql", "MySQL"],
    ["sqlite", "SQLite"],
    ["redis", "Redis"],
  ])("labels the %s logo for screen readers", (engine, label) => {
    render(<EngineIcon engine={engine} />);

    expect(screen.getByRole("img", { name: label })).toBeInTheDocument();
  });
});
