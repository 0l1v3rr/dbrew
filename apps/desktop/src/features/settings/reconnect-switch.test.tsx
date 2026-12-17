import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReconnectSwitch } from "@/features/settings/reconnect-switch.tsx";
import { mockCommands } from "@/test/tauri.ts";

describe("ReconnectSwitch", () => {
  it("shows the saved setting", async () => {
    mockCommands({ get_reconnect: () => true });

    render(<ReconnectSwitch />);

    await waitFor(() => {
      expect(screen.getByRole("switch", { name: "Reconnect" })).toBeChecked();
    });
  });

  it("saves the setting when it is switched on", async () => {
    const setReconnect = vi.fn(() => null);
    mockCommands({ get_reconnect: () => false, set_reconnect: setReconnect });
    render(<ReconnectSwitch />);

    fireEvent.click(screen.getByRole("switch", { name: "Reconnect" }));

    await waitFor(() => {
      expect(setReconnect).toHaveBeenCalledWith({ reconnect: true });
    });
  });
});
