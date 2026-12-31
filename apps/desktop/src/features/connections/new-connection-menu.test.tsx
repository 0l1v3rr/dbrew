import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NewConnectionMenu } from "@/features/connections/new-connection-menu.tsx";

describe("NewConnectionMenu", () => {
  it("gives the engine that was picked", async () => {
    const onSelect = vi.fn();
    render(<NewConnectionMenu onSelect={onSelect} />);

    fireEvent.click(screen.getByRole("button", { name: "New Connection" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Redis/ }));

    expect(onSelect).toHaveBeenCalledExactlyOnceWith("redis");
  });
});
