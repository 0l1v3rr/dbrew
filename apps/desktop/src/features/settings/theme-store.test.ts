import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTheme, initTheme, setTheme } from "@/features/settings/theme-store.ts";
import { mockCommands } from "@/test/tauri.ts";

function stubSystemDark(matches: boolean): void {
  vi.stubGlobal("matchMedia", () => ({ matches, addEventListener: vi.fn() }));
}

describe("theme store", () => {
  beforeEach(() => {
    document.documentElement.classList.remove("dark");
  });

  it("applies the theme saved in the store on start", async () => {
    stubSystemDark(true);
    mockCommands({ get_theme: () => "light" });

    await initTheme();

    expect(getTheme()).toBe("light");
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("follows the system appearance when the theme is system", async () => {
    stubSystemDark(true);
    mockCommands({ get_theme: () => "system" });

    await initTheme();

    expect(document.documentElement).toHaveClass("dark");
  });

  it("falls back to dark when the store cannot be read", async () => {
    stubSystemDark(false);
    mockCommands({
      get_theme: () => {
        throw new Error("database is locked");
      },
    });

    await initTheme();

    expect(getTheme()).toBe("dark");
  });

  it("saves a new theme to the store", () => {
    stubSystemDark(false);
    const saved = vi.fn();
    mockCommands({ set_theme: saved });

    setTheme("system");

    expect(saved).toHaveBeenCalledWith({ theme: "system" });
  });
});
