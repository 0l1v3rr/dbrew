import {
  BracesIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  FastForwardIcon,
  GaugeIcon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  SquareIcon,
  TableIcon,
  TextIcon,
  Trash2Icon,
  WrapTextIcon,
} from "lucide-react";
import { EnvironmentBadge } from "@/components/environment-badge.tsx";
import { PlugPlusIcon } from "@/components/plug-plus-icon.tsx";
import { RowActionsMenu } from "@/components/row-actions-menu.tsx";
import { environments } from "@/components/environment.ts";
import { Shortcut } from "@/components/shortcut.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { ButtonGroup, ButtonGroupText } from "@/components/ui/button-group.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group.tsx";
import { Toggle } from "@/components/ui/toggle.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { GalleryExample } from "@/features/gallery/gallery-example.tsx";
import { GallerySection } from "@/features/gallery/gallery-section.tsx";
import { UpdateButton } from "@/features/updates/update-button.tsx";

const variants = [
  { variant: "default", label: "Run" },
  { variant: "secondary", label: "Secondary" },
  { variant: "outline", label: "Outline" },
  { variant: "ghost", label: "Ghost" },
  { variant: "destructive", label: "Drop Table" },
  { variant: "link", label: "Link" },
] as const;

export function ActionsSection(): React.JSX.Element {
  return (
    <GallerySection
      id="actions"
      title="Actions"
      description="One primary action per area. Toolbars use ghost and outline, destructive only for data loss."
    >
      <GalleryExample
        title="Button Variants"
        description="Default is the single main action, for example Run."
      >
        <div className="flex flex-wrap items-center gap-3">
          {variants.map(({ variant, label }) => (
            <Button key={variant} variant={variant}>
              {label}
            </Button>
          ))}
          <Button disabled>Disabled</Button>
        </div>
      </GalleryExample>
      <div className="grid gap-6 md:grid-cols-2">
        <GalleryExample
          title="Update Button"
          description="At the bottom of the sidebar: check, checking, a new version, installing."
        >
          <div className="flex flex-wrap items-center gap-3">
            {(["idle", "checking", "available", "installing"] as const).map((status) => (
              <UpdateButton
                key={status}
                status={status}
                version="0.12.0"
                onCheck={() => undefined}
                onInstall={() => undefined}
              />
            ))}
          </div>
        </GalleryExample>
        <GalleryExample
          title="New Connection"
          description="One icon for it, in the toolbar and in every menu."
        >
          <TooltipIconButton label="New Connection" size="icon" className="text-muted-foreground">
            <PlugPlusIcon />
          </TooltipIconButton>
        </GalleryExample>
        <GalleryExample
          title="Sizes"
          description="sm is the default in toolbars, xs inside dense panels."
        >
          <div className="flex flex-wrap items-center gap-3">
            <Button size="xs">Extra Small</Button>
            <Button size="sm">Small</Button>
            <Button>Default</Button>
            <Button size="lg">Large</Button>
          </div>
        </GalleryExample>
        <GalleryExample
          title="With Icons and Loading"
          description="Icon-only buttons are a TooltipIconButton: one label for the tooltip and the aria-label."
        >
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm">
              <PlayIcon data-icon="inline-start" />
              Run
            </Button>
            <Button size="sm" variant="outline">
              Export
              <DownloadIcon data-icon="inline-end" />
            </Button>
            <Button size="sm" disabled>
              <Spinner data-icon="inline-start" />
              Running
            </Button>
            <TooltipIconButton label="Refresh" shortcut={["mod", "r"]}>
              <RefreshCwIcon />
            </TooltipIconButton>
            <TooltipIconButton label="Delete Rows" className="hover:text-destructive">
              <Trash2Icon />
            </TooltipIconButton>
          </div>
        </GalleryExample>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <GalleryExample title="Button Group" description="Split buttons and pagers.">
          <div className="flex flex-wrap items-center gap-3">
            <ButtonGroup>
              <Button size="sm">
                <PlayIcon data-icon="inline-start" />
                Run
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button size="icon-sm" aria-label="Run Options" />}>
                  <ChevronDownIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuGroup>
                    <DropdownMenuItem>
                      <PlayIcon />
                      Run Statement
                      <DropdownMenuShortcut>
                        <Shortcut keys={["mod", "enter"]} />
                      </DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      <FastForwardIcon />
                      Run Script
                      <DropdownMenuShortcut>
                        <Shortcut keys={["mod", "shift", "enter"]} />
                      </DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      <GaugeIcon />
                      Explain Analyze
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </ButtonGroup>
            <ButtonGroup>
              <Button size="icon-sm" variant="outline" aria-label="Previous Page">
                <ChevronLeftIcon />
              </Button>
              <ButtonGroupText className="font-mono text-xs">1-500 of 12,408</ButtonGroupText>
              <Button size="icon-sm" variant="outline" aria-label="Next Page">
                <ChevronRightIcon />
              </Button>
            </ButtonGroup>
            <Button size="sm" variant="outline">
              <SquareIcon data-icon="inline-start" />
              Cancel Query
            </Button>
          </div>
        </GalleryExample>
        <GalleryExample
          title="Toggle and Toggle Group"
          description="For 2 to 5 mutually exclusive views."
        >
          <div className="flex flex-wrap items-center gap-3">
            <ToggleGroup variant="outline" size="sm" spacing={0} defaultValue={["table"]}>
              <ToggleGroupItem value="table" aria-label="Table View">
                <TableIcon />
                Table
              </ToggleGroupItem>
              <ToggleGroupItem value="json" aria-label="JSON View">
                <BracesIcon />
                JSON
              </ToggleGroupItem>
              <ToggleGroupItem value="text" aria-label="Text View">
                <TextIcon />
                Text
              </ToggleGroupItem>
            </ToggleGroup>
            <Toggle variant="outline" size="sm" aria-label="Wrap Lines">
              <WrapTextIcon />
              Wrap
            </Toggle>
          </div>
        </GalleryExample>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <GalleryExample
          title="Badges"
          description="Environments use the status colors; production is always red."
        >
          <div className="flex flex-wrap items-center gap-2">
            {environments.map((environment) => (
              <EnvironmentBadge key={environment} environment={environment} />
            ))}
            <Badge variant="secondary">PostgreSQL 17</Badge>
            <Badge variant="outline" className="font-mono">
              int8
            </Badge>
            <Badge variant="outline" className="font-mono">
              timestamptz
            </Badge>
            <Badge>
              <PlusIcon data-icon="inline-start" />3 pending
            </Badge>
          </div>
        </GalleryExample>
        <GalleryExample
          title="Row Actions"
          description="RowActionsMenu: three dots on hover with the same items as the right-click menu."
        >
          <div className="group/row flex h-7 items-center gap-1.5 rounded-md pr-1 pl-2 text-[13px] hover:bg-accent/60 has-data-popup-open:bg-accent/60">
            <TableIcon className="size-4 text-muted-foreground" />
            <span className="truncate">orders</span>
            <RowActionsMenu label="Table Actions" className="ml-auto">
              <DropdownMenuGroup>
                <DropdownMenuItem>
                  <RefreshCwIcon />
                  Refresh
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive">
                  <Trash2Icon />
                  Drop Table
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </RowActionsMenu>
          </div>
        </GalleryExample>
        <GalleryExample
          title="Keyboard Shortcuts"
          description="Mod is Command on macOS and Ctrl elsewhere."
        >
          <div className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-sm">
            <span>Command Palette</span>
            <Shortcut keys={["mod", "k"]} />
            <span>Run Statement</span>
            <Shortcut keys={["mod", "enter"]} />
            <span>New Query</span>
            <Shortcut keys={["mod", "t"]} />
            <span>Save Changes</span>
            <Shortcut keys={["mod", "s"]} />
            <span>Find in Results</span>
            <Shortcut keys={["mod", "f"]} />
          </div>
        </GalleryExample>
      </div>
    </GallerySection>
  );
}
