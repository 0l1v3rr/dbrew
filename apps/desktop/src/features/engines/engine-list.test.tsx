import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EngineList } from "@/features/engines/engine-list.tsx";
import { mockCommands } from "@/test/tauri.ts";

describe("EngineList", () => {
  it("lists the engines the backend supports", async () => {
    mockCommands({
      list_engines: () => [
        { id: "postgres", label: "PostgreSQL" },
        { id: "redis", label: "Redis" },
      ],
    });

    render(<EngineList />);

    expect(await screen.findByText("PostgreSQL")).toBeInTheDocument();
    expect(screen.getByText("Redis")).toBeInTheDocument();
  });

  it("shows the error when the backend call fails", async () => {
    mockCommands({
      list_engines: () => {
        throw new Error("backend unavailable");
      },
    });

    render(<EngineList />);

    expect(await screen.findByText(/backend unavailable/)).toBeInTheDocument();
  });

  it("explains that engines load in the desktop app when running in a browser", async () => {
    render(<EngineList />);

    expect(await screen.findByText(/open the desktop app/i)).toBeInTheDocument();
  });
});
