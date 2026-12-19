import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Release } from "@/features/whats-new/changelog.ts";
import { ReleaseNotes } from "@/features/whats-new/release-notes.tsx";

const releases: Release[] = [
  {
    version: "0.2.0",
    date: "2026-12-18",
    title: "Second",
    changes: [{ type: "added", text: "Query tabs" }],
  },
  {
    version: "0.1.0",
    date: "2026-12-01",
    title: "First",
    changes: [{ type: "fixed", text: "Sorting numbers" }],
  },
];

describe("ReleaseNotes", () => {
  it("shows one version at a time, starting with the unreleased changes", () => {
    render(<ReleaseNotes releases={releases} unreleased={[{ type: "added", text: "MySQL" }]} />);

    expect(screen.getByText("MySQL")).toBeInTheDocument();
    expect(screen.queryByText("Query tabs")).not.toBeInTheDocument();
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
  });

  it("pages to older and newer versions", () => {
    render(<ReleaseNotes releases={releases} />);
    const older = screen.getByRole("button", { name: "Older Version" });

    fireEvent.click(older);

    expect(screen.getByText("Sorting numbers")).toBeInTheDocument();
    expect(older).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Newer Version" }));

    expect(screen.getByText("Query tabs")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Newer Version" })).toBeDisabled();
  });
});
