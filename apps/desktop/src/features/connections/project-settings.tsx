import { DownloadIcon, ImageUpIcon, Trash2Icon, Undo2Icon } from "lucide-react";
import { useRef, useState } from "react";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { EnvironmentBadge } from "@/components/environment-badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { DeleteProjectDialog } from "@/features/connections/delete-project-dialog.tsx";
import { ProjectIcon } from "@/features/connections/project-icon.tsx";
import { readIconFile } from "@/features/connections/read-icon-file.ts";
import { connectionName, type Project } from "@/features/connections/types.ts";
import type { ConnectionStore } from "@/features/connections/use-connection-store.ts";
import { SettingsRow } from "@/features/settings/settings-row.tsx";
import { SettingsSection } from "@/features/settings/settings-section.tsx";

export type ProjectSettingsProps = {
  project: Project;
  store: ConnectionStore;
  onDeleted: () => void;
};

export function ProjectSettings({
  project,
  store,
  onDeleted,
}: ProjectSettingsProps): React.JSX.Element {
  const [deleting, setDeleting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const connections = (store.layout[project.id] ?? []).flatMap((id) => {
    const connection = store.connections.get(id);
    return connection ? [connection] : [];
  });

  return (
    <>
      <SettingsSection>
        <SettingsRow title="Name" description="Shown in the sidebar and in project pickers.">
          <Input
            aria-label="Project name"
            value={project.name}
            className="w-64"
            onChange={(event) => {
              store.updateProject(project.id, { name: event.target.value });
            }}
          />
        </SettingsRow>
        <SettingsRow title="Website" description="The site of the app that uses these databases.">
          <Input
            type="url"
            aria-label="Project website"
            placeholder="https://example.com"
            value={project.url ?? ""}
            className="w-64"
            onChange={(event) => {
              store.updateProject(project.id, { url: event.target.value || undefined });
            }}
          />
        </SettingsRow>
        <SettingsRow
          title="Icon"
          description="An image from your computer or the website's icon. PNG, SVG or ICO up to 512 KB."
        >
          <ProjectIcon project={project} className="size-6 text-xs" />
          {project.icon && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Remove Icon"
              onClick={() => {
                store.updateProject(project.id, { icon: undefined });
              }}
            >
              <Undo2Icon />
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={!project.url}
            onClick={() => {
              toast.add({ title: "Fetching website icons is not available yet", type: "info" });
            }}
          >
            <DownloadIcon data-icon="inline-start" className="text-muted-foreground" />
            From Website
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              fileInput.current?.click();
            }}
          >
            <ImageUpIcon data-icon="inline-start" className="text-muted-foreground" />
            Choose File
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) {
                return;
              }
              readIconFile(file)
                .then((icon) => {
                  store.updateProject(project.id, { icon });
                })
                .catch((error: unknown) => {
                  toast.add({
                    title: "Could not use this icon",
                    description: error instanceof Error ? error.message : undefined,
                    type: "error",
                  });
                });
            }}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Connections">
        {connections.length === 0 ? (
          <SettingsRow
            title="No connections yet"
            description="Drag connections onto the project in the sidebar."
          />
        ) : (
          connections.map((connection) => (
            <div key={connection.id} className="flex items-center gap-3 px-4 py-2.5">
              <EngineIcon engine={connection.engine} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium">{connectionName(connection)}</span>
                <span className="truncate font-mono text-xs text-muted-foreground">
                  {connection.host}
                </span>
              </span>
              {connection.environment && (
                <EnvironmentBadge
                  kind={connection.environment.kind}
                  label={connection.environment.label}
                  className="ml-auto"
                />
              )}
            </div>
          ))
        )}
      </SettingsSection>
      <SettingsSection title="Danger Zone">
        <SettingsRow
          title="Delete Project"
          description="Removes the project, and its connections if you choose to."
        >
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              setDeleting(true);
            }}
          >
            <Trash2Icon data-icon="inline-start" />
            Delete
          </Button>
        </SettingsRow>
      </SettingsSection>
      <DeleteProjectDialog
        project={deleting ? project : null}
        connectionCount={connections.length}
        onCancel={() => {
          setDeleting(false);
        }}
        onConfirm={(_project, withConnections) => {
          setDeleting(false);
          store.deleteProject(project.id, withConnections);
          onDeleted();
        }}
      />
    </>
  );
}
