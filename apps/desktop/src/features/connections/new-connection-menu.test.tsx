import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NewConnectionMenu } from "@/features/connections/new-connection-menu.tsx";

describe("NewConnectionMenu", () => {
  it("lists engines that are coming soon but does not let you pick them", async () => {
    const onSelect = vi.fn();
    render(<NewConnectionMenu onSelect={onSelect} />);

    fireEvent.click(screen.getByRole("button", { name: "New Connection" }));
    const mariadb = await screen.findByRole("menuitem", { name: /MariaDB/ });
    fireEvent.click(mariadb);
    fireEvent.click(screen.getByRole("menuitem", { name: /^PostgreSQL/ }));

    expect(mariadb).toHaveAttribute("aria-disabled", "true");
    expect(mariadb).toHaveTextContent("Coming Soon");
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("postgres");
  });
});
