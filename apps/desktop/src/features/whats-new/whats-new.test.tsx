import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Release } from "@/features/whats-new/changelog.ts";
import { WhatsNew } from "@/features/whats-new/whats-new.tsx";

const release: Release = {
  version: "1.2.0",
  date: "2027-01-31",
  title: "Faster grid",
  changes: [
    { type: "added", text: "Copy cells as CSV." },
    { type: "fixed", text: "Sorting by date columns." },
  ],
};

describe("WhatsNew", () => {
  it("shows the release version, title and date", () => {
    render(<WhatsNew release={release} />);

    expect(screen.getByRole("heading", { name: "What's New in 1.2.0" })).toBeInTheDocument();
    expect(screen.getByText("Faster grid")).toBeInTheDocument();
    expect(screen.getByText("2027-01-31")).toBeInTheDocument();
  });

  it("labels every change with its type", () => {
    render(<WhatsNew release={release} />);

    const items = screen.getAllByRole("listitem");

    expect(items).toHaveLength(2);
    expect(within(items[0] ?? document.body).getByText("Added")).toBeInTheDocument();
    expect(within(items[1] ?? document.body).getByText("Fixed")).toBeInTheDocument();
  });
});
