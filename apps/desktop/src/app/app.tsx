import { lazy, Suspense } from "react";
import { HomePage } from "@/app/home-page.tsx";
import { Toaster } from "@/components/ui/toast.tsx";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { useLocationHash } from "@/hooks/use-location-hash.ts";

const GalleryPage = lazy(async () => ({
  default: (await import("@/features/gallery/gallery-page.tsx")).GalleryPage,
}));

export function App(): React.JSX.Element {
  const hash = useLocationHash();

  return (
    <TooltipProvider>
      <Toaster>
        {hash.startsWith("#/components") ? (
          <Suspense>
            <GalleryPage />
          </Suspense>
        ) : (
          <HomePage />
        )}
      </Toaster>
    </TooltipProvider>
  );
}
