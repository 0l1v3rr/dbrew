import { InfoIcon, PaletteIcon, SlidersHorizontalIcon } from "lucide-react";
import { Switch } from "@/components/ui/switch.tsx";
import { ColorSchemePicker } from "@/features/settings/color-scheme-picker.tsx";
import { OptionSelect } from "@/features/settings/option-select.tsx";
import { ReconnectSwitch } from "@/features/settings/reconnect-switch.tsx";

export type SettingsPageId = "general" | "appearance" | "about" | `project:${string}`;

export type SettingsItem = {
  page: "general" | "appearance";
  section: string;
  title: string;
  description: string;
  stacked?: boolean;
  control: React.ReactNode;
};

export const settingsPages = [
  { id: "general", label: "General", icon: SlidersHorizontalIcon },
  { id: "appearance", label: "Appearance", icon: PaletteIcon },
  { id: "about", label: "About", icon: InfoIcon },
] as const satisfies { id: SettingsPageId; label: string; icon: React.ComponentType }[];

export const settingsItems: SettingsItem[] = [
  {
    page: "general",
    section: "Startup",
    title: "Restore Tabs",
    description: "Reopen the tabs of your last session when DBrew starts.",
    control: <Switch defaultChecked aria-label="Restore tabs" />,
  },
  {
    page: "general",
    section: "Startup",
    title: "Reconnect",
    description:
      "Connect again to the connections that were open when DBrew closed. One that asks for a password stays closed until you open it.",
    control: <ReconnectSwitch />,
  },
  {
    page: "general",
    section: "Data",
    title: "Row Limit",
    description: "Rows loaded at once in tables and query results.",
    control: (
      <OptionSelect
        label="Row limit"
        defaultValue="500"
        options={["100", "500", "1000", "5000"].map((value) => ({ label: value, value }))}
      />
    ),
  },
  {
    page: "general",
    section: "Data",
    title: "Confirm Changes on Production",
    description: "Show the SQL and ask before saving changes on a production connection.",
    control: <Switch defaultChecked aria-label="Confirm changes on production" />,
  },
  {
    page: "general",
    section: "Updates",
    title: "Check for Updates",
    description: "Ask GitHub for a new version on startup. Nothing else leaves this machine.",
    control: <Switch defaultChecked aria-label="Check for updates" />,
  },
  {
    page: "appearance",
    section: "Theme",
    title: "Color Scheme",
    description: "System follows the appearance of your operating system.",
    stacked: true,
    control: <ColorSchemePicker />,
  },
  {
    page: "appearance",
    section: "Editor",
    title: "Font Size",
    description: "Text size in the SQL editor and the data grid.",
    control: (
      <OptionSelect
        label="Font size"
        defaultValue="13"
        options={["12", "13", "14", "15", "16"].map((value) => ({ label: `${value} px`, value }))}
      />
    ),
  },
  {
    page: "appearance",
    section: "Editor",
    title: "Line Numbers",
    description: "Show line numbers next to SQL.",
    control: <Switch defaultChecked aria-label="Line numbers" />,
  },
];

export function searchSettings(query: string): SettingsItem[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return [];
  }
  return settingsItems.filter((item) =>
    [item.title, item.description, item.section].some((text) =>
      text.toLowerCase().includes(needle),
    ),
  );
}
