import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "@/components/ui/toast.tsx";
import { Update } from "@tauri-apps/plugin-updater";
import { findUpdate, installUpdate } from "@/features/updates/api.ts";
import { checkForUpdates, installFoundUpdate } from "@/features/updates/check-for-updates.ts";
import { getUpdateState, setUpdateState } from "@/features/updates/update-store.ts";

vi.mock("@/features/updates/api.ts", () => ({
  findUpdate: vi.fn(),
  installUpdate: vi.fn(),
}));

vi.mock("@/features/diagnostics/api.ts", () => ({ logWarning: vi.fn() }));

const update = new Update({ rid: 1, currentVersion: "0.7.0", version: "0.8.0", rawJson: {} });

describe("checkForUpdates", () => {
  beforeEach(() => {
    setUpdateState({ kind: "idle" });
    vi.mocked(installUpdate).mockReset();
    vi.spyOn(toast, "add").mockReturnValue("toast");
    vi.spyOn(toast, "close");
    vi.spyOn(toast, "update");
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

  it("keeps the update it found when a later check fails", async () => {
    vi.mocked(findUpdate).mockResolvedValueOnce(update).mockRejectedValueOnce(new Error("offline"));
    await checkForUpdates(true);

    await checkForUpdates(false);

    expect(getUpdateState()).toEqual({ kind: "available", update });
  });

  it("installs the update it found once, and takes its offer away", async () => {
    vi.mocked(findUpdate).mockResolvedValue(update);
    vi.mocked(installUpdate).mockReturnValue(new Promise(() => undefined));
    await checkForUpdates(true);

    installFoundUpdate();
    installFoundUpdate();

    expect(installUpdate).toHaveBeenCalledExactlyOnceWith(update);
    expect(toast.close).toHaveBeenCalledWith("toast");
  });

  it("offers the update again when installing it failed", async () => {
    vi.mocked(findUpdate).mockResolvedValue(update);
    vi.mocked(installUpdate).mockRejectedValue(new Error("disk full"));
    await checkForUpdates(true);

    installFoundUpdate();

    await vi.waitFor(() => {
      expect(toast.update).toHaveBeenCalledWith(
        "toast",
        expect.objectContaining({
          title: "Could not install the update",
          description: "disk full",
        }),
      );
    });
    expect(getUpdateState()).toEqual({ kind: "available", update });
  });
});
