import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AboutSettings } from "@/features/settings/about-settings.tsx";

describe("AboutSettings", () => {
  it("links to the component gallery in development", () => {
    render(<AboutSettings />);

    expect(screen.getByText("Open Gallery").closest("a")).toHaveAttribute("href", "#/components");
  });

  it("hides the component gallery link in release builds", () => {
    vi.stubEnv("DEV", false);

    render(<AboutSettings />);

    expect(screen.queryByText("Open Gallery")).not.toBeInTheDocument();
  });
});
