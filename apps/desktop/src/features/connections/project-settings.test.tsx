import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/ui/toast.tsx";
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

  it("uses the icon fetched from the website", async () => {
    const updateProject = vi.fn(() => null);
    const fetchProjectIcon = vi.fn(() => "data:image/png;base64,cG5n");
    mockCommands({
      list_projects: () => [{ id: "p1", name: "Shop", url: "https://shop.test", icon: null }],
      list_connections: () => [],
      update_project: updateProject,
      fetch_project_icon: fetchProjectIcon,
    });
    render(<Harness />);

    fireEvent.click(await screen.findByRole("button", { name: "From Website" }));

    await waitFor(() => {
      expect(updateProject).toHaveBeenCalledWith({
        project: {
          id: "p1",
          name: "Shop",
          url: "https://shop.test",
          icon: "data:image/png;base64,cG5n",
        },
      });
    });
    expect(fetchProjectIcon).toHaveBeenCalledWith({ url: "https://shop.test" });
  });

  it("shows why the website icon could not be fetched", async () => {
    mockCommands({
      list_projects: () => [{ id: "p1", name: "Shop", url: "https://shop.test", icon: null }],
      list_connections: () => [],
      fetch_project_icon: () => {
        throw new Error("The website has no icon DBrew can use (an image up to 512 KB)");
      },
    });
    render(
      <>
        <Harness />
        <Toaster />
      </>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "From Website" }));

    expect(
      await screen.findByText("The website has no icon DBrew can use (an image up to 512 KB)"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "From Website" })).toBeEnabled();
  });
});
