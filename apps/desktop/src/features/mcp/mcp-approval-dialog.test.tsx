import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { McpApproval } from "@/features/mcp/api.ts";
import { McpApprovalDialog } from "@/features/mcp/mcp-approval-dialog.tsx";

const approval: McpApproval = {
  id: 7,
  connectionId: "c1",
  connection: "Shop Production",
  client: "claude-code",
  sql: "UPDATE products SET price = 12 WHERE id = 1234",
};

describe("McpApprovalDialog", () => {
  it("shows who wants to run which SQL on which connection", () => {
    render(<McpApprovalDialog approval={approval} onAnswer={vi.fn()} />);

    expect(screen.getByText(/claude-code wants to run this SQL on/)).toBeInTheDocument();
    expect(screen.getByText("Shop Production")).toBeInTheDocument();
    expect(screen.getByText(approval.sql)).toBeInTheDocument();
  });

  it("approves only when the user says so", () => {
    const onAnswer = vi.fn();
    render(<McpApprovalDialog approval={approval} onAnswer={onAnswer} />);

    fireEvent.click(screen.getByRole("button", { name: "Run on Production" }));

    expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("denies the change", () => {
    const onAnswer = vi.fn();
    render(<McpApprovalDialog approval={approval} onAnswer={onAnswer} />);

    fireEvent.click(screen.getByRole("button", { name: "Deny" }));

    expect(onAnswer).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("denies the change when the dialog is dismissed", () => {
    const onAnswer = vi.fn();
    render(<McpApprovalDialog approval={approval} onAnswer={onAnswer} />);

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(onAnswer).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("stays closed while nothing waits", () => {
    render(<McpApprovalDialog approval={null} onAnswer={vi.fn()} />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
