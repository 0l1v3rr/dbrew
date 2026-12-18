import { ResizableHandle } from "@/components/ui/resizable.tsx";

export function PanelHandle(): React.JSX.Element {
  return (
    <ResizableHandle className="z-10 after:w-[3px] after:transition-colors aria-[orientation=horizontal]:after:h-[3px] data-[separator=active]:after:bg-primary data-[separator=hover]:after:bg-primary" />
  );
}
