import { InfoIcon, PaletteIcon, PlugIcon, SlidersHorizontalIcon } from "lucide-react";
import { Switch } from "@/components/ui/switch.tsx";
import { ColorSchemePicker } from "@/features/settings/color-scheme-picker.tsx";
import { PreferenceSelect } from "@/features/settings/preference-select.tsx";
import { PreferenceSwitch } from "@/features/settings/preference-switch.tsx";
import { rowLimits } from "@/features/settings/preferences-store.ts";
import { ReconnectSwitch } from "@/features/settings/reconnect-switch.tsx";

export type SettingsPageId = "general" | "appearance" | "mcp" | "about" | `project:${string}`;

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
  { id: "mcp", label: "MCP", icon: PlugIcon },
  { id: "about", label: "About", icon: InfoIcon },
] as const satisfies { id: SettingsPageId; label: string; icon: React.ComponentType }[];

export const settingsItems: SettingsItem[] = [
  {
    page: "general",
    section: "Startup",
    title: "Restore Tabs",
    description: "Reopen the tabs of your last session when DBrew starts.",
    control: <PreferenceSwitch name="restoreTabs" label="Restore tabs" />,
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
    description: "Rows a table loads at once. Each tab can change it for itself.",
    control: (
      <PreferenceSelect
        name="rowLimit"
        label="Row limit"
        options={rowLimits.map((limit) => ({
          label: limit.toLocaleString(),
          value: String(limit),
        }))}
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
    description: "Text size in the data grid and the SQL editor.",
    control: (
      <PreferenceSelect
        name="fontSize"
        label="Font size"
        options={["12", "13", "14", "15", "16"].map((value) => ({ label: `${value} px`, value }))}
      />
    ),
  },
  {
    page: "appearance",
    section: "Editor",
    title: "Line Numbers",
    description: "Show line numbers next to SQL.",
    control: <PreferenceSwitch name="lineNumbers" label="Line numbers" />,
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
