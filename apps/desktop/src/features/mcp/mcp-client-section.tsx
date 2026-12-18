import { CopyIcon, EyeIcon, EyeOffIcon } from "lucide-react";
import { useState } from "react";
import { CodeBlock } from "@/components/code-block.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { loadMcpToken, newMcpToken } from "@/features/mcp/api.ts";
import { clientSetups, HIDDEN_TOKEN } from "@/features/mcp/client-setups.ts";
import { SettingsRow } from "@/features/settings/settings-row.tsx";
import { SettingsSection } from "@/features/settings/settings-section.tsx";
import { copyText } from "@/lib/copy-text.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type McpClientSectionProps = {
  name: string;
  port: number;
};

export function McpClientSection({ name, port }: McpClientSectionProps): React.JSX.Element {
  const [token, setToken] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const setups = clientSetups(name, port, visible && token ? token : HIDDEN_TOKEN);

  function withToken(run: (token: string) => void): void {
    if (token) {
      run(token);
      return;
    }
    loadMcpToken().then(
      (loaded) => {
        setToken(loaded);
        run(loaded);
      },
      (error: unknown) => {
        toast.add({
          title: "Could not read the token",
          description: errorMessage(error),
          type: "error",
        });
      },
    );
  }

  return (
    <SettingsSection title="Connect a Client">
      <SettingsRow
        title="Token"
        description="Every client sends it with each request. It is kept in your keychain."
        stacked
      >
        <CodeBlock className="min-w-0 flex-1">{visible && token ? token : HIDDEN_TOKEN}</CodeBlock>
        <TooltipIconButton
          label={visible ? "Hide Token" : "Show Token"}
          aria-pressed={visible}
          onClick={() => {
            if (visible) {
              setVisible(false);
            } else {
              withToken(() => {
                setVisible(true);
              });
            }
          }}
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </TooltipIconButton>
        <TooltipIconButton
          label="Copy Token"
          onClick={() => {
            withToken((loaded) => void copyText(loaded, "the token"));
          }}
        >
          <CopyIcon />
        </TooltipIconButton>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setConfirming(true);
          }}
        >
          New Token
        </Button>
      </SettingsRow>
      <SettingsRow
        title="Setup"
        description="Copy puts the real token in, also while it is hidden here."
        stacked
      >
        <Tabs defaultValue="claude-code" className="w-full min-w-0">
          <TabsList>
            {setups.map((setup) => (
              <TabsTrigger key={setup.id} value={setup.id}>
                {setup.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {setups.map((setup, index) => (
            <TabsContent key={setup.id} value={setup.id} className="flex flex-col gap-2">
              <p className="text-xs text-muted-foreground">{setup.hint}</p>
              <div className="flex items-start gap-2">
                <CodeBlock className="min-w-0 flex-1">{setup.code}</CodeBlock>
                <TooltipIconButton
                  label={`Copy ${setup.label} Setup`}
                  onClick={() => {
                    withToken((loaded) => {
                      const code = clientSetups(name, port, loaded)[index]?.code ?? "";
                      void copyText(code, `the ${setup.label} setup`);
                    });
                  }}
                >
                  <CopyIcon />
                </TooltipIconButton>
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </SettingsRow>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Create a New Token?</AlertDialogTitle>
            <AlertDialogDescription>
              The current token stops working at once. Every client needs the new one before it can
              connect again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirming(false);
                newMcpToken().then(
                  (created) => {
                    setToken(created);
                    toast.add({ title: "Created a new token", type: "success" });
                  },
                  (error: unknown) => {
                    toast.add({
                      title: "Could not create a token",
                      description: errorMessage(error),
                      type: "error",
                    });
                  },
                );
              }}
            >
              Create Token
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsSection>
  );
}
