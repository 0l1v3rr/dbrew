import { lazy, Suspense } from "react";
import { AppShell } from "@/app/app-shell.tsx";
import { Toaster } from "@/components/ui/toast.tsx";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { useLocationHash } from "@/hooks/use-location-hash.ts";

const GalleryPage = import.meta.env.DEV
  ? lazy(async () => ({
      default: (await import("@/features/gallery/gallery-page.tsx")).GalleryPage,
    }))
  : null;

export function App(): React.JSX.Element {
  const hash = useLocationHash();

  return (
    <TooltipProvider>
      <Toaster>
        {GalleryPage && hash.startsWith("#/components") ? (
          <Suspense>
            <GalleryPage />
          </Suspense>
        ) : (
          <AppShell />
        )}
      </Toaster>
    </TooltipProvider>
  );
}
