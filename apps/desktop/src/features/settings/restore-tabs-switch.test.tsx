import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { defaultPreferences } from "@/features/settings/api.ts";
import { initPreferences } from "@/features/settings/preferences-store.ts";
import { RestoreTabsSwitch } from "@/features/settings/restore-tabs-switch.tsx";
import { mockCommands } from "@/test/tauri.ts";

describe("RestoreTabsSwitch", () => {
  it("shows the saved setting", async () => {
    mockCommands({ get_preferences: () => ({ ...defaultPreferences, restoreTabs: false }) });
    await initPreferences();

    render(<RestoreTabsSwitch />);

    expect(screen.getByRole("switch", { name: "Restore tabs" })).not.toBeChecked();
  });

  it("saves the setting when it is switched off", async () => {
    const save = vi.fn(() => null);
    mockCommands({ get_preferences: () => defaultPreferences, set_preferences: save });
    await initPreferences();
    render(<RestoreTabsSwitch />);

    fireEvent.click(screen.getByRole("switch", { name: "Restore tabs" }));

    await waitFor(() => {
      expect(save).toHaveBeenCalledWith({
        preferences: { ...defaultPreferences, restoreTabs: false },
      });
    });
  });
});
