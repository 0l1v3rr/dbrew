import { Shortcut, type ShortcutKey } from "@/components/shortcut.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";

export type TooltipIconButtonProps = Omit<React.ComponentProps<typeof Button>, "aria-label"> & {
  label: string;
  shortcut?: ShortcutKey[];
};

export function TooltipIconButton({
  label,
  shortcut,
  variant = "ghost",
  size = "icon-sm",
  children,
  ...props
}: TooltipIconButtonProps): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button variant={variant} size={size} aria-label={label} {...props} />}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {shortcut && <Shortcut keys={shortcut} />}
      </TooltipContent>
    </Tooltip>
  );
}
