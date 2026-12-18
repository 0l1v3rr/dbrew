import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "@/components/ui/toast.tsx";
import { Update } from "@tauri-apps/plugin-updater";
import { findUpdate } from "@/features/updates/api.ts";
import { checkForUpdates } from "@/features/updates/check-for-updates.ts";

vi.mock("@/features/updates/api.ts", () => ({
  findUpdate: vi.fn(),
  installUpdate: vi.fn(),
}));

vi.mock("@/features/diagnostics/api.ts", () => ({ logWarning: vi.fn() }));

const update = new Update({ rid: 1, currentVersion: "0.7.0", version: "0.8.0", rawJson: {} });

describe("checkForUpdates", () => {
  beforeEach(() => {
    vi.spyOn(toast, "add").mockReturnValue("toast");
  });

  it("offers a new version", async () => {
    vi.mocked(findUpdate).mockResolvedValue(update);

    await checkForUpdates(true);

    expect(toast.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: "DBrew 0.8.0 is available", timeout: 0 }),
    );
  });

  it("stays silent at startup when there is nothing new", async () => {
    vi.mocked(findUpdate).mockResolvedValue(null);

    await checkForUpdates(true);

    expect(toast.add).not.toHaveBeenCalled();
  });

  it("says so when asked and there is nothing new", async () => {
    vi.mocked(findUpdate).mockResolvedValue(null);

    await checkForUpdates(false);

    expect(toast.add).toHaveBeenCalledWith({ title: "DBrew is up to date", type: "success" });
  });

  it("shows why a check that was asked for failed", async () => {
    vi.mocked(findUpdate).mockRejectedValue(new Error("offline"));

    await checkForUpdates(false);

    expect(toast.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Could not check for updates", description: "offline" }),
    );
  });
});
