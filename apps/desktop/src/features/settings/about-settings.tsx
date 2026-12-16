import { BugIcon, ExternalLinkIcon, LayoutGridIcon, ScaleIcon } from "lucide-react";
import { BrandMark } from "@/components/brand-mark.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { openExternal } from "@/features/settings/api.ts";
import { SettingsRow } from "@/features/settings/settings-row.tsx";
import { SettingsSection } from "@/features/settings/settings-section.tsx";
import { changelog, latestRelease } from "@/features/whats-new/changelog.ts";
import { ReleaseNotes } from "@/features/whats-new/release-notes.tsx";

const repoUrl = "https://github.com/0l1v3rr/dbrew";

function open(url: string): void {
  openExternal(url).catch(() => {
    toast.add({ title: "Could not open the link", type: "error" });
  });
}

export function AboutSettings(): React.JSX.Element {
  const { version } = latestRelease();

  return (
    <>
      <div className="flex items-center gap-4">
        <BrandMark variant="tile" className="size-14" />
        <div className="flex flex-col gap-1">
          <h3 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            DBrew
            <Badge variant="secondary" className="font-mono">
              {version}
            </Badge>
          </h3>
          <p className="text-sm text-muted-foreground">
            A clean database client with a built-in MCP server.
          </p>
        </div>
      </div>
      <SettingsSection title="App">
        <SettingsRow title="Version" description="The version of DBrew you are running.">
          <span className="font-mono text-sm">{version}</span>
        </SettingsRow>
        <SettingsRow title="Source Code" description="DBrew is free and open source on GitHub.">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              open(repoUrl);
            }}
          >
            <ExternalLinkIcon data-icon="inline-start" className="text-muted-foreground" />
            GitHub
          </Button>
        </SettingsRow>
        <SettingsRow title="License" description="Released under the MIT License.">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              open(`${repoUrl}/blob/main/LICENSE`);
            }}
          >
            <ScaleIcon data-icon="inline-start" className="text-muted-foreground" />
            View License
          </Button>
        </SettingsRow>
        <SettingsRow title="Feedback" description="Found a bug or have an idea? Open an issue.">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              open(`${repoUrl}/issues/new`);
            }}
          >
            <BugIcon data-icon="inline-start" className="text-muted-foreground" />
            Report Issue
          </Button>
        </SettingsRow>
        <SettingsRow
          title="Privacy"
          description="No accounts, analytics or telemetry. Connections, history and settings stay on this machine."
        />
      </SettingsSection>
      {import.meta.env.DEV && (
        <SettingsSection title="Development">
          <SettingsRow
            title="Component Gallery"
            description="Every shared component with demo data. Only shown in development builds."
          >
            <Button
              variant="outline"
              size="sm"
              render={<a href="#/components" />}
              nativeButton={false}
            >
              <LayoutGridIcon data-icon="inline-start" className="text-muted-foreground" />
              Open Gallery
            </Button>
          </SettingsRow>
        </SettingsSection>
      )}
      <SettingsSection title="Changelog">
        <ReleaseNotes releases={changelog.releases} unreleased={changelog.unreleased} />
      </SettingsSection>
    </>
  );
}
