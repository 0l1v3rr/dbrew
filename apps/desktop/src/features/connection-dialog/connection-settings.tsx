import type { EngineInfo, Field } from "@/bindings.gen.ts";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import type { Project } from "@/features/connections/types.ts";
import { defaultConnectionName, fileName } from "@/features/connections/to-connection.ts";
import { AuthFields } from "@/features/connection-dialog/auth-fields.tsx";
import { ConnectionField } from "@/features/connection-dialog/connection-field.tsx";
import {
  type ConnectionDraft,
  type DraftErrors,
  fieldErrorKey,
  type SavedSecrets,
  type SettingsTab,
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
  const authFields =
    engine.authMethods.find((method) => method.id === draft.authMethod)?.fields ?? [];

  function renderField(field: Field): React.JSX.Element {
    const { key } = field;
    if (field.kind.type === "secret") {
      return (
        <ConnectionField
          key={key}
          field={field}
          value={draft.secrets[key] ?? ""}
          secret={{
            save: draft.saveSecrets[key] ?? true,
            alreadySaved: saved.fields.includes(key),
            onSaveChange: (save) => {
              onChange({
                saveSecrets: { ...draft.saveSecrets, [key]: save },
                secrets: { ...draft.secrets, [key]: save ? (draft.secrets[key] ?? "") : "" },
              });
            },
          }}
          onValueChange={(value) => {
            onChange({ secrets: { ...draft.secrets, [key]: String(value) } });
          }}
        />
      );
    }
    return (
      <ConnectionField
        key={key}
        field={field}
        value={draft.values[key]}
        error={errors[fieldErrorKey(field)]}
        onValueChange={(value) => {
          onChange({ values: { ...draft.values, [key]: value } });
        }}
      />
    );
  }

  const endpointFields = engine.fields.map(renderField);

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
            <ServerFields draft={draft} errors={errors} onChange={onChange}>
              {endpointFields}
            </ServerFields>
          ) : (
            <FileFields draft={draft} errors={errors} onChange={onChange}>
              {endpointFields}
            </FileFields>
          )}
          {engine.authMethods.length > 0 && (
            <AuthFields
              engine={engine}
              method={draft.authMethod}
              onMethodChange={(authMethod) => {
                onChange({ authMethod });
              }}
            >
              {authFields.map(renderField)}
            </AuthFields>
          )}
          <GeneralFields
            draft={draft}
            defaultName={defaultConnectionName(
              server ? draft.host : fileName(draft.path),
              draft.values.database,
            )}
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
