import {
  BracesIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { GalleryExample } from "@/features/gallery/gallery-example.tsx";
import { GallerySection } from "@/features/gallery/gallery-section.tsx";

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
        <GalleryExample title="With Icons and Loading">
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
            <Tooltip>
              <TooltipTrigger
                render={<Button size="icon-sm" variant="ghost" aria-label="Refresh" />}
              >
                <RefreshCwIcon />
              </TooltipTrigger>
              <TooltipContent>
                Refresh <Shortcut keys={["mod", "r"]} />
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger
                render={<Button size="icon-sm" variant="ghost" aria-label="Delete Rows" />}
              >
                <Trash2Icon />
              </TooltipTrigger>
              <TooltipContent>Delete Rows</TooltipContent>
            </Tooltip>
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
                      Run Statement
                      <DropdownMenuShortcut>
                        <Shortcut keys={["mod", "enter"]} />
                      </DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      Run Script
                      <DropdownMenuShortcut>
                        <Shortcut keys={["mod", "shift", "enter"]} />
                      </DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem>Explain Analyze</DropdownMenuItem>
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
            <EnvironmentBadge kind="development" label="dev" />
            <EnvironmentBadge kind="testing" label="test" />
            <EnvironmentBadge kind="production" label="prod" />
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
