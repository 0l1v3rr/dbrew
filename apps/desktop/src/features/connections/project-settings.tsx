import { GlobeIcon, ImageUpIcon, Trash2Icon, Undo2Icon } from "lucide-react";
import { useRef, useState } from "react";
import { ConnectionSummary } from "@/components/connection-summary.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { fetchProjectIcon } from "@/features/connections/api.ts";
import { DeleteProjectDialog } from "@/features/connections/delete-project-dialog.tsx";
import { ProjectIcon } from "@/features/connections/project-icon.tsx";
import { readIconFile } from "@/features/connections/read-icon-file.ts";
import { connectionName, type Project } from "@/features/connections/types.ts";
import type { ConnectionStore } from "@/features/connections/use-connection-store.ts";
import { SettingsRow } from "@/features/settings/settings-row.tsx";
import { SettingsSection } from "@/features/settings/settings-section.tsx";
import { errorMessage } from "@/lib/error-message.ts";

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
  const [name, setName] = useState(project.name);
  const [fetchingIcon, setFetchingIcon] = useState(false);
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
            value={name}
            className="w-64"
            onChange={(event) => {
              setName(event.target.value);
              const trimmed = event.target.value.trim();
              if (trimmed) {
                store.updateProject(project.id, { name: trimmed });
              }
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
              store.updateProject(project.id, { url: event.target.value || null });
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
              className="hover:text-destructive"
              aria-label="Remove Icon"
              onClick={() => {
                store.updateProject(project.id, { icon: null });
              }}
            >
              <Undo2Icon />
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={!project.url || fetchingIcon}
            onClick={() => {
              if (!project.url) {
                return;
              }
              setFetchingIcon(true);
              fetchProjectIcon(project.url)
                .then((icon) => {
                  store.updateProject(project.id, { icon });
                })
                .catch((error: unknown) => {
                  toast.add({
                    title: "Could not fetch the website icon",
                    description: errorMessage(error),
                    type: "error",
                  });
                })
                .finally(() => {
                  setFetchingIcon(false);
                });
            }}
          >
            {fetchingIcon ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <GlobeIcon data-icon="inline-start" className="text-muted-foreground" />
            )}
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
            <div key={connection.id} className="flex px-4 py-2.5">
              <ConnectionSummary
                engine={connection.engine}
                name={connectionName(connection)}
                host={connection.host}
                environment={connection.environment}
              />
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
