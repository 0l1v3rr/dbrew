import { Workbench } from "@/features/gallery/blocks/workbench.tsx";
import { GallerySection } from "@/features/gallery/gallery-section.tsx";

export function WorkbenchSection(): React.JSX.Element {
  return (
    <GallerySection
      id="workbench"
      title="Workbench"
      description="Everything together: projects, environments, schema tree, tabs, editor and results. Pick prod to see the production marking."
    >
      <Workbench />
    </GallerySection>
  );
}
