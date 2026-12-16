import { PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { EngineInfo } from "@/bindings.gen.ts";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { listEngines } from "@/features/engines/api.ts";

export function NewConnectionMenu(): React.JSX.Element {
  const [engines, setEngines] = useState<EngineInfo[]>([]);

  useEffect(() => {
    listEngines()
      .then(setEngines)
      .catch(() => {
        setEngines([]);
      });
  }, []);

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="New Connection"
                  className="text-muted-foreground"
                />
              }
            />
          }
        >
          <PlusIcon />
        </TooltipTrigger>
        <TooltipContent>New connection</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="start" className="min-w-56">
        {engines.length > 0 && (
          <>
            <DropdownMenuGroup>
              {engines.map((engine) => (
                <DropdownMenuItem key={engine.id}>
                  <EngineIcon engine={engine.id} size="sm" />
                  {engine.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuGroup>
          <DropdownMenuItem>
            <PlusIcon />
            New Connection
            <DropdownMenuShortcut>
              <Shortcut keys={["mod", "shift", "n"]} />
            </DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
