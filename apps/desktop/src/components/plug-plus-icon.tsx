import { PlugIcon, PlusIcon } from "lucide-react";

/** The icon of New Connection, wherever it is offered. The mask cuts the plug out around the plus. */
export function PlugPlusIcon(): React.JSX.Element {
  return (
    <span aria-hidden data-slot="icon" className="relative flex">
      <PlugIcon className="size-4 mask-[radial-gradient(circle_at_15px_15px,transparent_5px,black_5px)]" />
      <PlusIcon strokeWidth={3} className="absolute -right-1 -bottom-1 size-2.5" />
    </span>
  );
}
