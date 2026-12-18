import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/ui/toast.tsx";
import { copyText } from "@/lib/copy-text.ts";

function mockClipboard(writeText: (text: string) => Promise<void>): void {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
}

describe("copyText", () => {
  it("writes the text and confirms it", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    mockClipboard(writeText);
    render(<Toaster />);

    await copyText("public.orders");

    expect(writeText).toHaveBeenCalledWith("public.orders");
    expect(await screen.findByText("Copied public.orders")).toBeInTheDocument();
  });

  it("confirms with a label instead of a text that must not be shown", async () => {
    mockClipboard(() => Promise.resolve());
    render(<Toaster />);

    await copyText("secret-token", "the token");

    expect(await screen.findByText("Copied the token")).toBeInTheDocument();
    expect(screen.queryByText(/secret-token/)).not.toBeInTheDocument();
  });

  it("shows an error when the clipboard refuses", async () => {
    mockClipboard(() => Promise.reject(new Error("Permission denied")));
    render(<Toaster />);

    await copyText("public.orders");

    expect(await screen.findByText("Could not copy")).toBeInTheDocument();
    expect(screen.getByText("Permission denied")).toBeInTheDocument();
    expect(screen.queryByText("Copied public.orders")).not.toBeInTheDocument();
  });
});
