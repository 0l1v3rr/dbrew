import { SearchXIcon } from "lucide-react";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";

export type DataGridEmptyProps = {
  top: number;
  message: string;
  action?: React.ReactNode;
};

export function DataGridEmpty({ top, message, action }: DataGridEmptyProps): React.JSX.Element {
  return (
    <Empty
      style={{ top }}
      className="pointer-events-none absolute inset-x-0 bottom-0 gap-3 rounded-none border-none bg-background p-4"
    >
      <EmptyHeader className="gap-1">
        <EmptyMedia variant="icon" className="mb-1 size-9 text-muted-foreground">
          <SearchXIcon />
        </EmptyMedia>
        <EmptyTitle className="text-sm">No rows</EmptyTitle>
        <EmptyDescription className="text-xs">{message}</EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent className="pointer-events-auto">{action}</EmptyContent>}
    </Empty>
  );
}
