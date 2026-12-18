import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { defaultPreferences } from "@/features/settings/api.ts";
import { PreferenceSwitch } from "@/features/settings/preference-switch.tsx";
import { initPreferences } from "@/features/settings/preferences-store.ts";
import { mockCommands } from "@/test/tauri.ts";

describe("PreferenceSwitch", () => {
  it("shows the saved setting", async () => {
    mockCommands({ get_preferences: () => ({ ...defaultPreferences, restoreTabs: false }) });
    await initPreferences();

    render(<PreferenceSwitch name="restoreTabs" label="Restore tabs" />);

    expect(screen.getByRole("switch", { name: "Restore tabs" })).not.toBeChecked();
  });

  it.each([
    ["restoreTabs", "Restore tabs"],
    ["lineNumbers", "Line numbers"],
    ["checkForUpdates", "Check for updates"],
  ] as const)("saves %s when it is switched off", async (name, label) => {
    const save = vi.fn(() => null);
    mockCommands({ get_preferences: () => defaultPreferences, set_preferences: save });
    await initPreferences();
    render(<PreferenceSwitch name={name} label={label} />);

    fireEvent.click(screen.getByRole("switch", { name: label }));

    await waitFor(() => {
      expect(save).toHaveBeenCalledWith({
        preferences: { ...defaultPreferences, [name]: false },
      });
    });
  });
});
