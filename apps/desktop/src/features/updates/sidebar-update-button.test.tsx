import { Update } from "@tauri-apps/plugin-updater";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { findUpdate, installUpdate } from "@/features/updates/api.ts";
import { SidebarUpdateButton } from "@/features/updates/sidebar-update-button.tsx";
import { setUpdateState } from "@/features/updates/update-store.ts";

vi.mock("@/features/updates/api.ts", () => ({
  findUpdate: vi.fn(),
  installUpdate: vi.fn(),
}));

const update = new Update({ rid: 1, currentVersion: "0.11.0", version: "0.12.0", rawJson: {} });

describe("SidebarUpdateButton", () => {
  beforeEach(() => {
    setUpdateState({ kind: "idle" });
  });

  it("checks for updates, and becomes the button that installs one", async () => {
    vi.mocked(findUpdate).mockResolvedValue(update);
    vi.mocked(installUpdate).mockReturnValue(new Promise(() => undefined));
    render(
      <TooltipProvider>
        <SidebarUpdateButton />
      </TooltipProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Check for Updates" }));
    fireEvent.click(await screen.findByRole("button", { name: "Update to DBrew 0.12.0" }));

    expect(installUpdate).toHaveBeenCalledExactlyOnceWith(update);
    expect(screen.getByRole("button", { name: "Update to DBrew 0.12.0" })).toBeDisabled();
  });

  it("can check again when there was nothing new", async () => {
    vi.mocked(findUpdate).mockResolvedValue(null);
    render(
      <TooltipProvider>
        <SidebarUpdateButton />
      </TooltipProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Check for Updates" }));

    expect(screen.getByRole("button", { name: "Check for Updates" })).toBeDisabled();
    await vi.waitFor(() => {
      expect(screen.getByRole("button", { name: "Check for Updates" })).toBeEnabled();
    });
  });
});
