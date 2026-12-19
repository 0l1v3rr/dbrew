import { ImageDownIcon, LayoutGridIcon, MaximizeIcon, MinusIcon, PlusIcon } from "lucide-react";
import { SearchInput } from "@/components/search-input.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";

export type DiagramToolbarProps = {
  search: string;
  keysOnly: boolean;
  zoom: number;
  disabled: boolean;
  saving: boolean;
  onSearchChange: (search: string) => void;
  onKeysOnlyChange: (keysOnly: boolean) => void;
  onZoom: (factor: number) => void;
  onZoomReset: () => void;
  onFit: () => void;
  onAutoLayout: () => void;
  onSaveImage: () => void;
  children: React.ReactNode;
};

const ZOOM_STEP = 1.25;

export function DiagramToolbar({
  search,
  keysOnly,
  zoom,
  disabled,
  saving,
  onSearchChange,
  onKeysOnlyChange,
  onZoom,
  onZoomReset,
  onFit,
  onAutoLayout,
  onSaveImage,
  children,
}: DiagramToolbarProps): React.JSX.Element {
  const divider = (
    <Separator
      orientation="vertical"
      className="mx-1 data-vertical:h-4 data-vertical:self-center"
    />
  );

  return (
    <div className="flex h-9 shrink-0 items-center gap-1 border-b px-1.5">
      <SearchInput
        value={search}
        onValueChange={onSearchChange}
        placeholder="Search tables and fields"
        label="Search diagram"
        className="h-7 w-60 shrink"
      />
      {divider}
      <ToggleGroup
        variant="outline"
        size="sm"
        spacing={0}
        value={[keysOnly ? "keys" : "all"]}
        onValueChange={([next]) => {
          if (next !== undefined) {
            onKeysOnlyChange(next === "keys");
          }
        }}
        aria-label="Fields"
      >
        <ToggleGroupItem value="all" className="h-6 px-2 text-xs">
          All Fields
        </ToggleGroupItem>
        <ToggleGroupItem value="keys" className="h-6 px-2 text-xs">
          Keys Only
        </ToggleGroupItem>
      </ToggleGroup>
      {children}
      <div className="ml-auto flex items-center gap-1 text-muted-foreground">
        <TooltipIconButton
          label="Zoom Out"
          size="icon-xs"
          disabled={disabled}
          onClick={() => {
            onZoom(1 / ZOOM_STEP);
          }}
        >
          <MinusIcon />
        </TooltipIconButton>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="xs"
                className="w-12 tabular-nums"
                disabled={disabled}
                onClick={onZoomReset}
              />
            }
          >
            {Math.round(zoom * 100)}%
          </TooltipTrigger>
          <TooltipContent>Zoom to 100%</TooltipContent>
        </Tooltip>
        <TooltipIconButton
          label="Zoom In"
          size="icon-xs"
          disabled={disabled}
          onClick={() => {
            onZoom(ZOOM_STEP);
          }}
        >
          <PlusIcon />
        </TooltipIconButton>
        <TooltipIconButton label="Fit to Screen" size="icon-xs" disabled={disabled} onClick={onFit}>
          <MaximizeIcon />
        </TooltipIconButton>
        {divider}
        <TooltipIconButton
          label="Auto Layout"
          size="icon-xs"
          disabled={disabled}
          onClick={onAutoLayout}
        >
          <LayoutGridIcon />
        </TooltipIconButton>
        <TooltipIconButton
          label="Save Image"
          size="icon-xs"
          disabled={disabled || saving}
          onClick={onSaveImage}
        >
          {saving ? <Spinner /> : <ImageDownIcon />}
        </TooltipIconButton>
      </div>
    </div>
  );
}
