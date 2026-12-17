import { waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { defaultPreferences } from "@/features/settings/api.ts";
import {
  getPreferences,
  initPreferences,
  setPreferences,
  subscribePreferences,
} from "@/features/settings/preferences-store.ts";
import { mockCommands } from "@/test/tauri.ts";

describe("preferences store", () => {
  it("loads the saved preferences", async () => {
    mockCommands({ get_preferences: () => ({ restoreTabs: false, rowLimit: 100, fontSize: 15 }) });

    await initPreferences();

    expect(getPreferences()).toEqual({ restoreTabs: false, rowLimit: 100, fontSize: 15 });
  });

  it("falls back to the defaults when loading fails", async () => {
    mockCommands({
      get_preferences: () => {
        throw new Error("store is locked");
      },
    });

    await initPreferences();

    expect(getPreferences()).toEqual(defaultPreferences);
  });

  it("saves a change together with the other preferences", async () => {
    const save = vi.fn(() => null);
    mockCommands({ get_preferences: () => defaultPreferences, set_preferences: save });
    await initPreferences();

    setPreferences({ rowLimit: 1000 });

    await waitFor(() => {
      expect(save).toHaveBeenCalledWith({ preferences: { ...defaultPreferences, rowLimit: 1000 } });
    });
  });

  it("tells subscribers about a change", async () => {
    mockCommands({ get_preferences: () => defaultPreferences, set_preferences: () => null });
    await initPreferences();
    const listener = vi.fn();
    const unsubscribe = subscribePreferences(listener);

    setPreferences({ fontSize: 14 });
    unsubscribe();

    expect(listener).toHaveBeenCalledOnce();
  });

  it("takes a change back when it cannot be saved", async () => {
    mockCommands({
      get_preferences: () => defaultPreferences,
      set_preferences: () => {
        throw new Error("disk is full");
      },
    });
    await initPreferences();

    setPreferences({ fontSize: 16 });

    await waitFor(() => {
      expect(getPreferences().fontSize).toBe(defaultPreferences.fontSize);
    });
  });
});
