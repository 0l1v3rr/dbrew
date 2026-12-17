import { PlugIcon, PlusIcon } from "lucide-react";
import type { Engine } from "@/bindings.gen.ts";
import { ComingSoonBadge } from "@/components/coming-soon-badge.tsx";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { useEngines } from "@/features/engines/use-engines.ts";

function PlugPlusIcon(): React.JSX.Element {
  return (
    <span aria-hidden className="relative flex">
      <PlugIcon />
      <PlusIcon
        strokeWidth={3}
        className="absolute -right-1 -bottom-1 size-2.5 rounded-full bg-sidebar"
      />
    </span>
  );
}

export type NewConnectionMenuProps = {
  onSelect: (engine?: Engine) => void;
};

export function NewConnectionMenu({ onSelect }: NewConnectionMenuProps): React.JSX.Element {
  const engines = useEngines();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <TooltipIconButton label="New Connection" size="icon" className="text-muted-foreground" />
        }
      >
        <PlugPlusIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          {engines.length > 0 ? (
            engines.map((engine) => (
              <DropdownMenuItem
                key={engine.id}
                className="text-[13px]"
                disabled={engine.comingSoon}
                onClick={() => {
                  onSelect(engine.id);
                }}
              >
                <EngineIcon engine={engine.id} size="sm" />
                {engine.label}
                {engine.comingSoon && <ComingSoonBadge className="ml-auto" />}
              </DropdownMenuItem>
            ))
          ) : (
            <DropdownMenuLabel className="font-normal text-muted-foreground">
              Engines load in the desktop app
            </DropdownMenuLabel>
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem
            className="text-[13px] whitespace-nowrap"
            onClick={() => {
              onSelect();
            }}
          >
            <PlugPlusIcon />
            New Connection...
            <DropdownMenuShortcut>
              <Shortcut
                keys={["mod", "shift", "n"]}
                className="*:h-4 *:min-w-4 *:px-0.5 *:text-[10px] [&_svg]:size-2.5"
              />
            </DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
