import { Shortcut, type ShortcutKey } from "@/components/shortcut.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";

export type TooltipIconButtonProps = Omit<React.ComponentProps<typeof Button>, "aria-label"> & {
  label: string;
  /** What the action does, on a second line of the tooltip. */
  description?: string;
  shortcut?: ShortcutKey[];
};

export function TooltipIconButton({
  label,
  description,
  shortcut,
  variant = "ghost",
  size = "icon-sm",
  children,
  ...props
}: TooltipIconButtonProps): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant={variant}
            size={size}
            aria-label={label}
            aria-description={description}
            {...props}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>
        {description === undefined ? (
          label
        ) : (
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">{label}</span>
            <span className="opacity-75">{description}</span>
          </span>
        )}
        {shortcut && <Shortcut keys={shortcut} />}
      </TooltipContent>
    </Tooltip>
  );
}
