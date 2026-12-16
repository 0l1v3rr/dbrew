import type { EngineInfo } from "@/bindings.gen.ts";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import type { Project } from "@/features/connections/types.ts";
import type {
  ConnectionDraft,
  DraftErrors,
  SavedSecrets,
  SettingsTab,
} from "@/features/connection-dialog/connection-draft.ts";
import { FileFields } from "@/features/connection-dialog/file-fields.tsx";
import { GeneralFields } from "@/features/connection-dialog/general-fields.tsx";
import { ServerFields } from "@/features/connection-dialog/server-fields.tsx";
import { SshFields } from "@/features/connection-dialog/ssh-fields.tsx";

function ErrorDot({ visible }: { visible: boolean }): React.JSX.Element | null {
  return visible ? (
    <span role="img" aria-label="Has errors" className="size-1.5 rounded-full bg-destructive" />
  ) : null;
}

export type ConnectionSettingsProps = {
  engine: EngineInfo;
  draft: ConnectionDraft;
  saved: SavedSecrets;
  errors: DraftErrors;
  projects: Project[];
  tab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
  onChange: (changes: Partial<ConnectionDraft>) => void;
};

export function ConnectionSettings({
  engine,
  draft,
  saved,
  errors,
  projects,
  tab,
  onTabChange,
  onChange,
}: ConnectionSettingsProps): React.JSX.Element {
  const server = engine.endpoint.kind === "server";
  const errorKeys = Object.keys(errors);

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        onTabChange(value === "ssh" ? "ssh" : "main");
      }}
      className="min-h-0 flex-1 gap-0"
    >
      <TabsList variant="line" className="w-full justify-start border-b px-5">
        <TabsTrigger value="main" className="flex-none">
          Main
          <ErrorDot visible={errorKeys.some((key) => !key.startsWith("ssh."))} />
        </TabsTrigger>
        {server && (
          <TabsTrigger value="ssh" className="flex-none">
            SSH
            {draft.ssh.enabled && (
              <span className="text-xs font-normal text-muted-foreground">On</span>
            )}
            <ErrorDot visible={errorKeys.some((key) => key.startsWith("ssh."))} />
          </TabsTrigger>
        )}
      </TabsList>
      <ScrollArea className="min-h-0 flex-1">
        <TabsContent
          value="main"
          className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-6 py-8"
        >
          {server ? (
            <ServerFields draft={draft} saved={saved} errors={errors} onChange={onChange} />
          ) : (
            <FileFields draft={draft} errors={errors} onChange={onChange} />
          )}
          <GeneralFields
            draft={draft}
            defaultName={server ? draft.database : (draft.path.split(/[\\/]/).at(-1) ?? "")}
            projects={projects}
            onChange={onChange}
          />
        </TabsContent>
        {server && (
          <TabsContent
            value="ssh"
            className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-6 py-8"
          >
            <SshFields
              ssh={draft.ssh}
              saved={saved}
              errors={errors}
              onChange={(changes) => {
                onChange({ ssh: { ...draft.ssh, ...changes } });
              }}
            />
          </TabsContent>
        )}
      </ScrollArea>
    </Tabs>
  );
}
