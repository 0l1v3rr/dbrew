import { FileCodeIcon, TableIcon } from "lucide-react";
import { useState } from "react";
import { EnvironmentBadge } from "@/components/environment-badge.tsx";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { closeTabs, type TabsState } from "@/components/workspace-tabs/tab-actions.ts";
import type { WorkspaceTabData } from "@/components/workspace-tabs/workspace-tab.tsx";
import { WorkspaceTabs } from "@/components/workspace-tabs/workspace-tabs.tsx";
import { WorkspaceTabMenu } from "@/components/workspace-tabs/workspace-tab-menu.tsx";
import { SchemaBrowser } from "@/features/gallery/blocks/schema-browser.tsx";
import { GalleryExample } from "@/features/gallery/gallery-example.tsx";
import { GallerySection } from "@/features/gallery/gallery-section.tsx";

const initialTabs: TabsState<WorkspaceTabData> = {
  tabs: [
    { id: "orders", title: "orders", icon: TableIcon },
    { id: "q1", title: "Failed orders yesterday", icon: FileCodeIcon, dirty: true },
    { id: "customers", title: "customers", icon: TableIcon },
    { id: "q2", title: "Revenue by country", icon: FileCodeIcon },
  ],
  activeId: "q1",
};

export function NavigationSection(): React.JSX.Element {
  const [tabs, setTabs] = useState(initialTabs);

  return (
    <GallerySection
      id="navigation"
      title="Navigation"
      description="Where am I and where can I go: schema tree, workspace tabs, breadcrumbs and view tabs."
    >
      <GalleryExample
        title="Workspace Tabs"
        description="Open tables and queries. A dot marks unsaved edits; middle click closes, right-click for more."
        className="p-0"
      >
        <WorkspaceTabs
          tabs={tabs.tabs}
          activeId={tabs.activeId}
          onActivate={(id) => {
            setTabs({ ...tabs, activeId: id });
          }}
          onClose={(id) => {
            setTabs(closeTabs(tabs, (tab) => tab.id !== id));
          }}
          onNew={() => {
            const id = `q${String(Date.now())}`;
            setTabs({
              tabs: [...tabs.tabs, { id, title: "New Query", icon: FileCodeIcon }],
              activeId: id,
            });
          }}
          contextMenu={(tab) => <WorkspaceTabMenu tab={tab} state={tabs} onChange={setTabs} />}
          className="rounded-t-xl"
        />
        <p className="p-5 text-sm text-muted-foreground">
          {tabs.tabs.find((tab) => tab.id === tabs.activeId)?.title ?? "No open tabs"}
        </p>
      </GalleryExample>
      <div className="grid gap-6 md:grid-cols-[18rem_1fr]">
        <GalleryExample
          title="Schema Tree"
          description="Arrow keys move, Right expands, Enter opens, right-click for actions."
          className="h-96 p-3"
        >
          <SchemaBrowser className="h-full" />
        </GalleryExample>
        <div className="flex min-w-0 flex-col gap-6">
          <GalleryExample title="Breadcrumb">
            <div className="flex flex-wrap items-center gap-3">
              <Breadcrumb>
                <BreadcrumbList>
                  <BreadcrumbItem>
                    <BreadcrumbLink href="#navigation">Shop</BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbLink href="#navigation">shop</BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbLink href="#navigation">public</BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage>orders</BreadcrumbPage>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
              <EnvironmentBadge environment="production" />
            </div>
          </GalleryExample>
          <GalleryExample title="View Tabs" description="Switch between views of one table.">
            <Tabs defaultValue="data">
              <TabsList>
                <TabsTrigger value="data">Data</TabsTrigger>
                <TabsTrigger value="structure">Structure</TabsTrigger>
                <TabsTrigger value="indexes">Indexes</TabsTrigger>
                <TabsTrigger value="ddl">DDL</TabsTrigger>
              </TabsList>
              <TabsContent value="data" className="pt-3 text-sm text-muted-foreground">
                The data grid for the table.
              </TabsContent>
              <TabsContent value="structure" className="pt-3 text-sm text-muted-foreground">
                Columns, types, defaults and constraints.
              </TabsContent>
              <TabsContent value="indexes" className="pt-3 text-sm text-muted-foreground">
                Indexes with their columns and size.
              </TabsContent>
              <TabsContent value="ddl" className="pt-3 text-sm text-muted-foreground">
                The CREATE TABLE statement.
              </TabsContent>
            </Tabs>
          </GalleryExample>
          <GalleryExample
            title="Line Tabs"
            description="For bottom panels: results, messages, history."
          >
            <Tabs defaultValue="results">
              <TabsList variant="line">
                <TabsTrigger value="results">Results</TabsTrigger>
                <TabsTrigger value="messages">Messages</TabsTrigger>
                <TabsTrigger value="history">History</TabsTrigger>
              </TabsList>
            </Tabs>
          </GalleryExample>
        </div>
      </div>
    </GallerySection>
  );
}
