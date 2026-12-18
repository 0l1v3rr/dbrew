import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useMcpApprovals } from "@/features/mcp/use-mcp-approvals.ts";
import { mockCommands } from "@/test/tauri.ts";

const first = { id: 1, connectionId: "c1", connection: "Shop", client: null, sql: "DELETE FROM a" };
const second = { ...first, id: 2, sql: "DELETE FROM b" };

describe("useMcpApprovals", () => {
  it("shows the change that waits longest", async () => {
    mockCommands({ list_mcp_approvals: () => [first, second] });

    const { result } = renderHook(() => useMcpApprovals());

    await waitFor(() => {
      expect(result.current.approval).toEqual(first);
    });
  });

  it("sends the answer and moves on to the next change", async () => {
    const answer = vi.fn(() => null);
    mockCommands({ list_mcp_approvals: () => [first, second], answer_mcp_approval: answer });
    const { result } = renderHook(() => useMcpApprovals());
    await waitFor(() => {
      expect(result.current.approval).toEqual(first);
    });

    act(() => {
      result.current.answer(false);
    });

    expect(result.current.approval).toEqual(second);
    await waitFor(() => {
      expect(answer).toHaveBeenCalledWith({ id: 1, approved: false });
    });
  });

  it("has nothing to show while no change waits", async () => {
    const list = vi.fn(() => []);
    mockCommands({ list_mcp_approvals: list });

    const { result } = renderHook(() => useMcpApprovals());

    await waitFor(() => {
      expect(list).toHaveBeenCalled();
    });
    expect(result.current.approval).toBeNull();
  });
});
