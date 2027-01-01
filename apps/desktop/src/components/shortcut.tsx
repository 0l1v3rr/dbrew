import {
  ArrowBigUpIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CommandIcon,
  CornerDownLeftIcon,
  OptionIcon,
} from "lucide-react";
import { Kbd, KbdGroup } from "@/components/ui/kbd.tsx";
import { isMac } from "@/lib/platform.ts";
import { cn } from "@/lib/utils.ts";

export type ShortcutKey = "mod" | "shift" | "alt" | "enter" | "up" | "down" | (string & {});

type KeyLabelProps = {
  shortcutKey: ShortcutKey;
  /** On the icon itself: a button or a menu item sizes every icon in it that has no size. */
  iconClassName: string;
};

function KeyLabel({ shortcutKey, iconClassName }: KeyLabelProps): React.ReactNode {
  switch (shortcutKey) {
    case "mod":
      return isMac ? <CommandIcon className={iconClassName} aria-label="Command" /> : "Ctrl";
    case "shift":
      return <ArrowBigUpIcon className={iconClassName} aria-label="Shift" />;
    case "alt":
      return isMac ? <OptionIcon className={iconClassName} aria-label="Option" /> : "Alt";
    case "enter":
      return <CornerDownLeftIcon className={iconClassName} aria-label="Enter" />;
    case "up":
      return <ArrowUpIcon className={iconClassName} aria-label="Up" />;
    case "down":
      return <ArrowDownIcon className={iconClassName} aria-label="Down" />;
    default:
      return shortcutKey.length === 1 ? shortcutKey.toUpperCase() : shortcutKey;
  }
}

export type ShortcutProps = {
  keys: ShortcutKey[];
  /** "sm" for a place that is full already: the sidebar, a menu. */
  size?: "default" | "sm";
  className?: string;
};

export function Shortcut({ keys, size = "default", className }: ShortcutProps): React.JSX.Element {
  return (
    <KbdGroup
      className={cn(size === "sm" && "gap-0.5 *:h-4 *:min-w-4 *:px-0.5 *:text-[10px]", className)}
    >
      {keys.map((key) => (
        <Kbd key={key}>
          <KeyLabel shortcutKey={key} iconClassName={size === "sm" ? "size-2.5" : "size-3"} />
        </Kbd>
      ))}
    </KbdGroup>
  );
}
