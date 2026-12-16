import { ArrowLeftIcon, ArrowRightIcon, ExternalLinkIcon, PlugZapIcon, XIcon } from "lucide-react";
import { useState } from "react";
import type { Engine, EngineInfo } from "@/bindings.gen.ts";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import { DialogClose, DialogDescription, DialogTitle } from "@/components/ui/dialog.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { toast } from "@/components/ui/toast.tsx";
import type { ConnectionSecrets, ConnectionInput } from "@/features/connections/api.ts";
import {
  type ConnectionDialogRequest,
  connectionName,
  type Project,
} from "@/features/connections/types.ts";
import {
  type ConnectionDraft,
  draftFromConnection,
  firstTabWithErrors,
  newDraft,
  noSavedSecrets,
  parseDraft,
  savedSecrets,
  type SettingsTab,
} from "@/features/connection-dialog/connection-draft.ts";
import { ConnectionSettings } from "@/features/connection-dialog/connection-settings.tsx";
import { EnginePicker } from "@/features/connection-dialog/engine-picker.tsx";
import { openExternal } from "@/features/settings/api.ts";
import { errorMessage } from "@/lib/error-message.ts";
import { requestEngineUrl } from "@/lib/links.ts";

type Step = "engine" | "settings";

export type ConnectionWizardProps = {
  request: ConnectionDialogRequest;
  engines: EngineInfo[];
  projects: Project[];
  onSave: (connection: ConnectionInput, secrets: ConnectionSecrets) => Promise<unknown>;
  onDone: () => void;
};

function initialDraft(
  request: ConnectionDialogRequest,
  engines: EngineInfo[],
): { engine: Engine; values: ConnectionDraft } | null {
  if (request.kind === "edit") {
    const { connection, projectId } = request;
    return { engine: connection.engine, values: draftFromConnection(connection, projectId) };
  }
  const engine = engines.find((entry) => entry.id === request.engine);
  return engine ? { engine: engine.id, values: newDraft(engine, request.projectId ?? null) } : null;
}

export function ConnectionWizard({
  request,
  engines,
  projects,
  onSave,
  onDone,
}: ConnectionWizardProps): React.JSX.Element {
  const editing = request.kind === "edit" ? request.connection : null;
  const requestedEngine = editing ? editing.engine : request.kind === "new" ? request.engine : null;
  const [engineId, setEngineId] = useState<Engine | null>(requestedEngine ?? null);
  const [step, setStep] = useState<Step>(requestedEngine ? "settings" : "engine");
  const [draft, setDraft] = useState(() => initialDraft(request, engines));
  const [tab, setTab] = useState<SettingsTab>("main");
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const engine = engines.find((entry) => entry.id === engineId);
  const settings = step === "settings" && engine && draft?.engine === engine.id ? draft : null;
  const parsed = engine && settings ? parseDraft(engine, settings.values) : null;
  const errors = showErrors && parsed && !parsed.success ? parsed.errors : {};

  function next(): void {
    if (!engine) {
      return;
    }
    if (draft?.engine !== engine.id) {
      const projectId =
        draft?.values.projectId ?? (request.kind === "new" ? request.projectId : null) ?? null;
      setDraft({ engine: engine.id, values: newDraft(engine, projectId) });
      setTab("main");
      setShowErrors(false);
    }
    setStep("settings");
  }

  function validated(): typeof parsed {
    if (parsed && !parsed.success) {
      setShowErrors(true);
      setTab(firstTabWithErrors(parsed.errors));
    }
    return parsed;
  }

  function save(): void {
    const result = validated();
    if (!result?.success) {
      return;
    }
    setSaving(true);
    setSaveError(null);
    onSave(result.connection, result.secrets).then(onDone, (error: unknown) => {
      setSaveError(errorMessage(error));
      setSaving(false);
    });
  }

  function testConnection(): void {
    if (validated()?.success) {
      toast.add({
        title: "Testing connections is not available yet",
        description: "It comes with the database drivers.",
        type: "info",
      });
    }
  }

  return (
    <form
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (settings) {
          save();
        } else {
          next();
        }
      }}
    >
      <header className="flex h-12 shrink-0 items-center gap-2 border-b pr-3 pl-6">
        {settings && engine && <EngineIcon engine={engine.id} size="sm" />}
        <DialogTitle className="truncate text-sm font-medium">
          {editing
            ? `Edit ${connectionName(editing)}`
            : settings && engine
              ? `New ${engine.label} Connection`
              : "New Connection"}
        </DialogTitle>
        {!editing && (
          <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">
            Step {settings ? 2 : 1} of 2
          </span>
        )}
        <DialogClose
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Close"
              className="ml-auto text-muted-foreground"
            />
          }
        >
          <XIcon />
        </DialogClose>
      </header>
      {settings && engine ? (
        <ConnectionSettings
          engine={engine}
          draft={settings.values}
          saved={editing ? savedSecrets(editing.config) : noSavedSecrets}
          errors={errors}
          projects={projects}
          tab={tab}
          onTabChange={setTab}
          onChange={(changes) => {
            setDraft({ engine: settings.engine, values: { ...settings.values, ...changes } });
          }}
        />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto px-6 py-8">
          <DialogDescription>Choose the database engine to connect to.</DialogDescription>
          <EnginePicker
            engines={engines}
            value={engineId}
            onValueChange={setEngineId}
            onConfirm={next}
          />
          <p className="mt-auto flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
            Missing a database?
            <Button
              type="button"
              variant="link"
              className="h-auto p-0"
              onClick={() => {
                openExternal(requestEngineUrl).catch(() => {
                  toast.add({ title: "Could not open the link", type: "error" });
                });
              }}
            >
              Request it on GitHub
              <ExternalLinkIcon data-icon="inline-end" />
            </Button>
          </p>
        </div>
      )}
      {saveError && (
        <Alert variant="destructive" className="mx-6 mb-4 w-auto">
          <AlertTitle>Could not save the connection</AlertTitle>
          <AlertDescription className="font-mono text-xs">{saveError}</AlertDescription>
        </Alert>
      )}
      <footer className="flex shrink-0 items-center gap-2 border-t px-6 py-4">
        {settings ? (
          <>
            {!editing && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setStep("engine");
                }}
              >
                <ArrowLeftIcon data-icon="inline-start" />
                Back
              </Button>
            )}
            <Button type="button" variant="outline" className="ml-auto" onClick={testConnection}>
              <PlugZapIcon data-icon="inline-start" className="text-muted-foreground" />
              Test Connection
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Spinner data-icon="inline-start" />}
              Save
            </Button>
          </>
        ) : (
          <>
            <DialogClose render={<Button type="button" variant="outline" className="ml-auto" />}>
              Cancel
            </DialogClose>
            <Button type="submit" disabled={!engine}>
              Next
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </>
        )}
      </footer>
    </form>
  );
}
