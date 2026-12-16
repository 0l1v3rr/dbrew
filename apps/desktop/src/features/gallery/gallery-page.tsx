import logoUrl from "@repo/assets/brand/icon-dark.svg";
import { ArrowLeftIcon } from "lucide-react";
import { lazy, Suspense } from "react";
import { ThemeToggle } from "@/features/settings/theme-toggle.tsx";
import { Button } from "@/components/ui/button.tsx";
import { WindowHeader } from "@/components/window-header.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { ActionsSection } from "@/features/gallery/sections/actions-section.tsx";
import { DataDisplaySection } from "@/features/gallery/sections/data-display-section.tsx";
import { FeedbackSection } from "@/features/gallery/sections/feedback-section.tsx";
import { FoundationsSection } from "@/features/gallery/sections/foundations-section.tsx";
import { InputsSection } from "@/features/gallery/sections/inputs-section.tsx";
import { NavigationSection } from "@/features/gallery/sections/navigation-section.tsx";
import { OverlaysSection } from "@/features/gallery/sections/overlays-section.tsx";

const DataGridSection = lazy(async () => ({
  default: (await import("@/features/gallery/sections/data-grid-section.tsx")).DataGridSection,
}));
const SqlEditorSection = lazy(async () => ({
  default: (await import("@/features/gallery/sections/sql-editor-section.tsx")).SqlEditorSection,
}));
const WorkbenchSection = lazy(async () => ({
  default: (await import("@/features/gallery/sections/workbench-section.tsx")).WorkbenchSection,
}));

const sections = [
  { id: "foundations", label: "Foundations" },
  { id: "actions", label: "Actions" },
  { id: "inputs", label: "Inputs" },
  { id: "navigation", label: "Navigation" },
  { id: "data-display", label: "Data Display" },
  { id: "feedback", label: "Feedback" },
  { id: "overlays", label: "Overlays" },
  { id: "data-grid", label: "Data Grid" },
  { id: "sql-editor", label: "SQL Editor" },
  { id: "workbench", label: "Workbench" },
];

export function GalleryPage(): React.JSX.Element {
  return (
    <div className="min-h-screen">
      <WindowHeader
        windowControls
        className="sticky top-0 z-20 h-14 gap-3 border-b bg-background/80 px-4 backdrop-blur md:px-6"
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back to Home"
          render={<a href="#" />}
          nativeButton={false}
        >
          <ArrowLeftIcon />
        </Button>
        <img src={logoUrl} alt="" className="size-6" />
        <h1 className="text-sm font-semibold">Component Gallery</h1>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </WindowHeader>
      <div className="mx-auto flex max-w-7xl gap-10 px-4 md:px-6">
        <nav
          aria-label="Sections"
          className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-44 shrink-0 flex-col gap-0.5 py-8 lg:flex"
        >
          {sections.map((section) => (
            <a
              key={section.id}
              href={`#/components/${section.id}`}
              onClick={(event) => {
                event.preventDefault();
                document.getElementById(section.id)?.scrollIntoView({ behavior: "smooth" });
              }}
              className="rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              {section.label}
            </a>
          ))}
        </nav>
        <main className="flex min-w-0 flex-1 flex-col gap-16 py-8">
          <FoundationsSection />
          <ActionsSection />
          <InputsSection />
          <NavigationSection />
          <DataDisplaySection />
          <FeedbackSection />
          <OverlaysSection />
          <Suspense fallback={<Skeleton className="h-[32rem] w-full rounded-xl" />}>
            <DataGridSection />
            <SqlEditorSection />
            <WorkbenchSection />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
