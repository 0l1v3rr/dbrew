import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NewConnectionMenu } from "@/features/connections/new-connection-menu.tsx";

describe("NewConnectionMenu", () => {
  it("lists engines that are coming soon but does not let you pick them", async () => {
    const onSelect = vi.fn();
    render(<NewConnectionMenu onSelect={onSelect} />);

    fireEvent.click(screen.getByRole("button", { name: "New Connection" }));
    const redis = await screen.findByRole("menuitem", { name: /Redis/ });
    fireEvent.click(redis);
    fireEvent.click(screen.getByRole("menuitem", { name: /^PostgreSQL/ }));

    expect(redis).toHaveAttribute("aria-disabled", "true");
    expect(redis).toHaveTextContent("Coming Soon");
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("postgres");
  });
});
