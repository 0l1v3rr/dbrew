import { DatabaseIcon, ExternalLinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { openExternal } from "@/features/settings/api.ts";
import { requestEngineUrl } from "@/lib/links.ts";

export function EngineRequest(): React.JSX.Element {
  return (
    <Item variant="muted" className="rounded-xl">
      <ItemMedia variant="icon" className="rounded-lg bg-background p-2 text-muted-foreground">
        <DatabaseIcon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>Missing a database?</ItemTitle>
        <ItemDescription>Tell us which one you need.</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            openExternal(requestEngineUrl).catch(() => {
              toast.add({ title: "Could not open the link", type: "error" });
            });
          }}
        >
          Request on GitHub
          <ExternalLinkIcon data-icon="inline-end" className="text-muted-foreground" />
        </Button>
      </ItemActions>
    </Item>
  );
}
