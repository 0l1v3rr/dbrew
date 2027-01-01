import {
  CircleAlertIcon,
  CircleIcon,
  DatabaseIcon,
  InfoIcon,
  PlusIcon,
  SearchXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { ProductionBadge } from "@/components/production-badge.tsx";
import { ProductionWarning } from "@/components/production-warning.tsx";
import { ReadOnlyBadge } from "@/components/read-only-badge.tsx";
import { StatusBar } from "@/components/status-bar.tsx";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { NotConnected } from "@/features/connections/not-connected.tsx";
import { GalleryExample } from "@/features/gallery/gallery-example.tsx";
import { GallerySection } from "@/features/gallery/gallery-section.tsx";

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function FeedbackSection(): React.JSX.Element {
  return (
    <GallerySection
      id="feedback"
      title="Feedback"
      description="Say what happened and what to do next. Errors keep the database message in mono."
    >
      <div className="grid gap-6 md:grid-cols-2">
        <GalleryExample title="Alerts" className="flex flex-col gap-3">
          <Alert>
            <InfoIcon />
            <AlertTitle>Read-only connection</AlertTitle>
            <AlertDescription>
              Edits are disabled. Change it in the connection settings.
            </AlertDescription>
          </Alert>
          <Alert className="border-warning/40 text-warning">
            <TriangleAlertIcon />
            <AlertTitle>UPDATE without WHERE</AlertTitle>
            <AlertDescription>This statement changes all 12,408 rows in orders.</AlertDescription>
            <AlertAction>
              <Button size="xs" variant="outline">
                Run Anyway
              </Button>
            </AlertAction>
          </Alert>
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>Could not connect</AlertTitle>
            <AlertDescription className="font-mono text-xs">
              FATAL: password authentication failed for user "readonly"
            </AlertDescription>
          </Alert>
        </GalleryExample>
        <div className="flex flex-col gap-6">
          <GalleryExample title="Toasts" description="Short confirmations, bottom right.">
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  toast.add({
                    title: "Copied 24 rows",
                    description: "As tab separated values.",
                    type: "success",
                  });
                }}
              >
                Success
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  toast.add({
                    title: "Query failed",
                    description: 'relation "order" does not exist',
                    type: "error",
                  });
                }}
              >
                Error
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  void toast.promise(wait(1500), {
                    loading: { title: "Saving 3 changes" },
                    success: {
                      title: "Saved 3 changes",
                      description: "Committed in one transaction.",
                    },
                    error: { title: "Save failed" },
                  });
                }}
              >
                Promise
              </Button>
            </div>
          </GalleryExample>
          <GalleryExample title="Progress and Spinner">
            <div className="flex flex-col gap-5">
              <Progress value={64}>
                <ProgressLabel>Exporting orders.csv</ProgressLabel>
                <ProgressValue />
              </Progress>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner />
                Running query, 2.4 s
              </div>
            </div>
          </GalleryExample>
        </div>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        <GalleryExample
          title="Skeleton"
          description="Loading a table, not a spinner."
          className="flex flex-col gap-2"
        >
          <Skeleton className="h-7 w-full" />
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="flex gap-2">
              <Skeleton className="h-5 w-1/4" />
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-5 w-1/4" />
            </div>
          ))}
        </GalleryExample>
        <GalleryExample title="Empty: First Run">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <DatabaseIcon />
              </EmptyMedia>
              <EmptyTitle>No connections yet</EmptyTitle>
              <EmptyDescription>
                Add a database, or let your AI client create one through MCP.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button size="sm">
                <PlusIcon data-icon="inline-start" />
                New Connection
              </Button>
            </EmptyContent>
          </Empty>
        </GalleryExample>
        <GalleryExample title="Empty: No Results">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchXIcon />
              </EmptyMedia>
              <EmptyTitle>No rows match</EmptyTitle>
              <EmptyDescription className="font-mono text-xs">status = 'refunded'</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button size="sm" variant="outline">
                Clear Filter
              </Button>
            </EmptyContent>
          </Empty>
        </GalleryExample>
        <GalleryExample
          title="Not Connected"
          description="What a table or query tab shows while its connection is closed or failed."
        >
          <NotConnected
            message="Connect to shop to load orders."
            onConnect={() => {
              toast.add({ title: "Connecting", type: "info" });
            }}
          />
        </GalleryExample>
      </div>
      <GalleryExample
        title="Production Badge and Status Bar"
        description="The status bar closes a table or query view. A production connection shows the red Production badge in it."
        className="overflow-hidden p-0"
      >
        <p className="h-24 p-4 text-sm text-muted-foreground">
          3 changes to orders will be saved in one transaction.
          <ProductionWarning />
        </p>
        <StatusBar>
          <span className="flex items-center gap-1.5">
            <CircleIcon className="size-2 fill-success text-success" />
            Connected
          </span>
          <ReadOnlyBadge reason="This database user may only read this table." />
          <ProductionBadge />
          <span className="ml-auto">12,408 rows</span>
          <span className="text-warning">3 pending</span>
        </StatusBar>
      </GalleryExample>
    </GallerySection>
  );
}
