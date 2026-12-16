import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProjectSettings } from "@/features/connections/project-settings.tsx";
import { useConnectionStore } from "@/features/connections/use-connection-store.ts";
import { mockCommands } from "@/test/tauri.ts";

function Harness(): React.JSX.Element | null {
  const store = useConnectionStore();
  const project = store.projects[0];
  return project ? <ProjectSettings project={project} store={store} onDeleted={vi.fn()} /> : null;
}

describe("ProjectSettings", () => {
  it("saves the trimmed name and skips blank names", async () => {
    const updateProject = vi.fn(() => null);
    mockCommands({
      list_projects: () => [{ id: "p1", name: "Shop", url: null, icon: null }],
      list_connections: () => [],
      update_project: updateProject,
    });
    render(<Harness />);
    const input = await screen.findByLabelText("Project name");

    fireEvent.change(input, { target: { value: "  " } });
    expect(input).toHaveValue("  ");

    fireEvent.change(input, { target: { value: " Store " } });
    await waitFor(() => {
      expect(updateProject).toHaveBeenCalledTimes(1);
    });
    expect(updateProject).toHaveBeenCalledWith({
      project: { id: "p1", name: "Store", url: null, icon: null },
    });
    expect(input).toHaveValue(" Store ");
  });
});
