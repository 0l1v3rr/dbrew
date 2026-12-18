import { UnplugIcon } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";

export type NotConnectedProps = {
  message: string;
  onConnect: () => void;
};

export function NotConnected({ message, onConnect }: NotConnectedProps): React.JSX.Element {
  return (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <UnplugIcon />
        </EmptyMedia>
        <EmptyTitle>Not Connected</EmptyTitle>
        <EmptyDescription>{message}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button size="sm" onClick={onConnect}>
          Connect
        </Button>
      </EmptyContent>
    </Empty>
  );
}
