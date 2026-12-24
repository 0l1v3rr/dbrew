import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CircleCheckIcon,
  CircleXIcon,
  PlugZapIcon,
  XIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import type { ConnectionTest, Engine, EngineInfo, Field, HostKey } from "@/bindings.gen.ts";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import { DialogClose, DialogDescription, DialogTitle } from "@/components/ui/dialog.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { toast } from "@/components/ui/toast.tsx";
import type { ConnectionSecrets, ConnectionInput } from "@/features/connections/api.ts";
import { ConnectionSecretsDialog } from "@/features/connections/connection-secrets-dialog.tsx";
import { HostKeyDialog } from "@/features/connections/host-key-dialog.tsx";
import {
  type ConnectionDialogRequest,
  connectionName,
  type Project,
} from "@/features/connections/types.ts";
import { testConnection } from "@/features/connection-dialog/api.ts";
import {
  type ConnectionDraft,
  draftFromConnection,
  firstTabWithErrors,
  newDraft,
  parseDraft,
  type SettingsTab,
} from "@/features/connection-dialog/connection-draft.ts";
import { ConnectionSettings } from "@/features/connection-dialog/connection-settings.tsx";
import { EnginePicker } from "@/features/connection-dialog/engine-picker.tsx";
import { EngineRequest } from "@/features/connection-dialog/engine-request.tsx";
import { ProposalNotice } from "@/features/connection-dialog/proposal-notice.tsx";
import { errorMessage } from "@/lib/error-message.ts";

type Step = "engine" | "settings";

type TestSecrets = { fields: Field[]; secrets: ConnectionSecrets };

type TestHostKey = { hostKey: HostKey; secrets: ConnectionSecrets };

type TestState =
  { status: "running" } | { status: "passed"; result: ConnectionTest } | { status: "failed" };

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
  const { proposal } = request;
  if (proposal) {
    const { connection, projectId } = proposal;
    const proposed = engines.find((entry) => entry.id === connection.engine);
    return proposed
      ? { engine: proposed.id, values: draftFromConnection(proposed, connection, projectId) }
      : null;
  }
  const id = request.kind === "edit" ? request.connection.engine : request.engine;
  const engine = engines.find((entry) => entry.id === id);
  if (request.kind === "edit") {
    const { connection, projectId } = request;
    return engine
      ? { engine: engine.id, values: draftFromConnection(engine, connection, projectId) }
      : null;
  }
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
  const [test, setTest] = useState<TestState | null>(null);
  const [testSecrets, setTestSecrets] = useState<TestSecrets | null>(null);
  const [testHostKey, setTestHostKey] = useState<TestHostKey | null>(null);
  const testRun = useRef(0);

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

  function runTest(secrets: ConnectionSecrets, ask: boolean, trustedHostKey: string | null): void {
    if (!parsed?.success) {
      return;
    }
    testRun.current += 1;
    const run = testRun.current;
    setTest({ status: "running" });
    testConnection(editing?.id ?? null, parsed.connection, secrets, ask, trustedHostKey).then(
      (outcome) => {
        if (testRun.current !== run) {
          return;
        }
        if (outcome.status === "passed") {
          setTest({ status: "passed", result: outcome.test });
          return;
        }
        setTest(null);
        if (outcome.status === "secretsNeeded") {
          setTestSecrets({ fields: outcome.fields, secrets });
        } else {
          setTestHostKey({ hostKey: outcome.hostKey, secrets });
        }
      },
      (error: unknown) => {
        if (testRun.current === run) {
          setTest({ status: "failed" });
          toast.add({
            title: "Could not connect",
            description: errorMessage(error),
            type: "error",
          });
        }
      },
    );
  }

  function startTest(): void {
    const result = validated();
    if (result?.success) {
      runTest(result.secrets, true, null);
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
      {settings && request.proposal && <ProposalNotice proposal={request.proposal} />}
      {settings && engine ? (
        <ConnectionSettings
          engine={engine}
          draft={settings.values}
          saved={editing?.config.savedSecrets ?? []}
          errors={errors}
          projects={projects}
          tab={tab}
          onTabChange={setTab}
          onChange={(changes) => {
            testRun.current += 1;
            setTest(null);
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
          <div className="mt-auto">
            <EngineRequest />
          </div>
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
            <span role="status" className="ml-auto flex min-w-0 items-center gap-1.5 text-xs">
              {test?.status === "passed" && (
                <>
                  <CircleCheckIcon aria-hidden className="size-3.5 shrink-0 text-success" />
                  <span className="truncate text-muted-foreground">
                    Connected to {test.result.server} in {test.result.elapsedMs} ms
                  </span>
                </>
              )}
              {test?.status === "failed" && (
                <>
                  <CircleXIcon aria-hidden className="size-3.5 shrink-0 text-destructive" />
                  <span className="truncate text-muted-foreground">Could not connect</span>
                </>
              )}
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={test?.status === "running"}
              onClick={startTest}
            >
              {test?.status === "running" ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <PlugZapIcon data-icon="inline-start" className="text-muted-foreground" />
              )}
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
      <ConnectionSecretsDialog
        fields={testSecrets?.fields ?? null}
        title="Test Connection"
        actionLabel="Test Connection"
        onSubmit={(secrets) => {
          setTestSecrets(null);
          if (testSecrets) {
            runTest({ ...testSecrets.secrets, ...secrets }, false, null);
          }
        }}
        onClose={() => {
          setTestSecrets(null);
        }}
      />
      <HostKeyDialog
        hostKey={testHostKey?.hostKey ?? null}
        actionLabel="Trust and Test"
        onTrust={(fingerprint) => {
          setTestHostKey(null);
          if (testHostKey) {
            runTest(testHostKey.secrets, false, fingerprint);
          }
        }}
        onClose={() => {
          setTestHostKey(null);
        }}
      />
    </form>
  );
}
