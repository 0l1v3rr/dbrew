import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HostKeyDialog } from "@/features/connections/host-key-dialog.tsx";

const hostKey = { host: "bastion", port: 22, fingerprint: "SHA256:abc", changed: false };

describe("HostKeyDialog", () => {
  it("shows the server and the fingerprint to compare", () => {
    render(
      <HostKeyDialog
        hostKey={hostKey}
        actionLabel="Trust and Connect"
        onTrust={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/has not connected to bastion:22 before/)).toBeInTheDocument();
    expect(screen.getByText("SHA256:abc")).toBeInTheDocument();
  });

  it("trusts the fingerprint it shows", () => {
    const onTrust = vi.fn();
    render(
      <HostKeyDialog
        hostKey={hostKey}
        actionLabel="Trust and Connect"
        onTrust={onTrust}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Trust and Connect" }));

    expect(onTrust).toHaveBeenCalledWith("SHA256:abc");
  });

  it("warns when the server shows another key than the trusted one", () => {
    render(
      <HostKeyDialog
        hostKey={{ ...hostKey, changed: true }}
        actionLabel="Trust and Connect"
        onTrust={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole("dialog", { name: "The SSH Server Key Changed" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Someone may be intercepting");
    expect(screen.getByRole("button", { name: "Trust the New Key" })).toBeInTheDocument();
  });
});
