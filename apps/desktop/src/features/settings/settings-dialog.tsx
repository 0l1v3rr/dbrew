import { SearchIcon, SearchXIcon, XIcon } from "lucide-react";
import { useState } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { ProjectIcon } from "@/features/connections/project-icon.tsx";
import { ProjectSettings } from "@/features/connections/project-settings.tsx";
import type { ConnectionStore } from "@/features/connections/use-connection-store.ts";
import { AboutSettings } from "@/features/settings/about-settings.tsx";
import {
  searchSettings,
  type SettingsPageId,
  settingsItems,
  settingsPages,
} from "@/features/settings/settings-items.tsx";
import { SettingsItemsPage } from "@/features/settings/settings-items-page.tsx";
import { cn } from "@/lib/utils.ts";

function NavItem({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-sm text-muted-foreground outline-none hover:bg-sidebar-accent/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring/50 [&_svg]:size-4 [&_svg]:shrink-0",
        active && "bg-sidebar-accent text-foreground hover:bg-sidebar-accent",
      )}
    >
      {children}
    </button>
  );
}

export type SettingsDialogProps = {
  page: SettingsPageId | null;
  store: ConnectionStore;
  onPageChange: (page: SettingsPageId | null) => void;
};

export function SettingsDialog({
  page,
  store,
  onPageChange,
}: SettingsDialogProps): React.JSX.Element {
  const [query, setQuery] = useState("");
  const current = page ?? "general";
  const project = current.startsWith("project:")
    ? store.projects.find((entry) => `project:${entry.id}` === current)
    : undefined;
  const searching = query.trim() !== "";
  const results = searchSettings(query);
  const title = searching
    ? "Search"
    : (project?.name ?? settingsPages.find((entry) => entry.id === current)?.label ?? "General");

  function go(next: SettingsPageId): void {
    setQuery("");
    onPageChange(next);
  }

  function renderPage(): React.ReactNode {
    if (searching) {
      return results.length > 0 ? (
        <SettingsItemsPage items={results} />
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchXIcon />
            </EmptyMedia>
            <EmptyTitle>No settings found</EmptyTitle>
            <EmptyDescription>Nothing matches "{query.trim()}".</EmptyDescription>
          </EmptyHeader>
        </Empty>
      );
    }
    if (project) {
      return (
        <ProjectSettings
          key={project.id}
          project={project}
          store={store}
          onDeleted={() => {
            go("general");
          }}
        />
      );
    }
    if (current === "about") {
      return <AboutSettings />;
    }
    return <SettingsItemsPage items={settingsItems.filter((item) => item.page === current)} />;
  }

  return (
    <Dialog
      open={page !== null}
      onOpenChange={(open) => {
        if (!open) {
          setQuery("");
          onPageChange(null);
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex h-[min(46rem,calc(100vh-4rem))] gap-0 overflow-hidden p-0 sm:max-w-5xl"
      >
        <nav
          aria-label="Settings"
          className="flex w-56 shrink-0 flex-col gap-4 border-r bg-inset p-3"
        >
          <InputGroup className="h-8">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              placeholder="Search"
              aria-label="Search settings"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
            />
          </InputGroup>
          <div className="flex flex-col gap-px">
            {settingsPages
              .filter((entry) => entry.id !== "about")
              .map(({ id, label, icon: Icon }) => (
                <NavItem
                  key={id}
                  active={!searching && current === id}
                  onClick={() => {
                    go(id);
                  }}
                >
                  <Icon />
                  {label}
                </NavItem>
              ))}
          </div>
          {store.projects.length > 0 && (
            <div className="flex min-h-0 flex-col gap-px">
              <span className="px-2 pb-1 text-xs font-medium text-muted-foreground">Projects</span>
              <ScrollArea className="min-h-0">
                {store.projects.map((entry) => (
                  <NavItem
                    key={entry.id}
                    active={!searching && project?.id === entry.id}
                    onClick={() => {
                      go(`project:${entry.id}`);
                    }}
                  >
                    <ProjectIcon project={entry} />
                    <span className="truncate">{entry.name}</span>
                  </NavItem>
                ))}
              </ScrollArea>
            </div>
          )}
          <div className="mt-auto">
            {settingsPages
              .filter((entry) => entry.id === "about")
              .map(({ id, label, icon: Icon }) => (
                <NavItem
                  key={id}
                  active={!searching && current === id}
                  onClick={() => {
                    go(id);
                  }}
                >
                  <Icon />
                  {label}
                </NavItem>
              ))}
          </div>
        </nav>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-12 shrink-0 items-center border-b pr-3 pl-6">
            <DialogTitle className="sr-only">Settings</DialogTitle>
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>Settings</BreadcrumbItem>
                {project && (
                  <>
                    <BreadcrumbSeparator />
                    <BreadcrumbItem>Projects</BreadcrumbItem>
                  </>
                )}
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>{title}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <DialogClose
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Close Settings"
                  className="ml-auto text-muted-foreground"
                />
              }
            >
              <XIcon />
            </DialogClose>
          </header>
          <ScrollArea className="min-h-0 flex-1">
            <div className="mx-auto flex max-w-2xl flex-col gap-8 px-6 py-8">{renderPage()}</div>
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
  );
}
