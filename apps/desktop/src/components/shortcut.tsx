import {
  ArrowBigUpIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CommandIcon,
  CornerDownLeftIcon,
  OptionIcon,
} from "lucide-react";
import { Kbd, KbdGroup } from "@/components/ui/kbd.tsx";

export type ShortcutKey = "mod" | "shift" | "alt" | "enter" | "up" | "down" | (string & {});

const isMac = navigator.userAgent.includes("Mac");

function KeyLabel({ shortcutKey }: { shortcutKey: ShortcutKey }): React.ReactNode {
  switch (shortcutKey) {
    case "mod":
      return isMac ? <CommandIcon aria-label="Command" /> : "Ctrl";
    case "shift":
      return <ArrowBigUpIcon aria-label="Shift" />;
    case "alt":
      return isMac ? <OptionIcon aria-label="Option" /> : "Alt";
    case "enter":
      return <CornerDownLeftIcon aria-label="Enter" />;
    case "up":
      return <ArrowUpIcon aria-label="Up" />;
    case "down":
      return <ArrowDownIcon aria-label="Down" />;
    default:
      return shortcutKey.length === 1 ? shortcutKey.toUpperCase() : shortcutKey;
  }
}

export type ShortcutProps = {
  keys: ShortcutKey[];
  className?: string;
};

export function Shortcut({ keys, className }: ShortcutProps): React.JSX.Element {
  return (
    <KbdGroup className={className}>
      {keys.map((key) => (
        <Kbd key={key}>
          <KeyLabel shortcutKey={key} />
        </Kbd>
      ))}
    </KbdGroup>
  );
}
