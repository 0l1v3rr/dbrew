import type { SpriteMap } from "@glideapps/glide-data-grid";
import {
  BracesIcon,
  CalendarIcon,
  FingerprintIcon,
  HashIcon,
  ToggleLeftIcon,
  TypeIcon,
} from "lucide-react";
import type { ColumnType, DataGridColumn } from "@/components/data-grid/types.ts";
import { ForeignKeyIcon } from "@/components/foreign-key-icon.tsx";
import { PrimaryKeyIcon } from "@/components/primary-key-icon.tsx";

type ColumnIconKey = ColumnType | "primaryKey" | "foreignKey";

type Icon = React.ComponentType<{ className?: string }>;

const columnIcons: Record<ColumnIconKey, { icon: Icon; svg: string }> = {
  text: {
    icon: TypeIcon,
    svg: '<path d="M12 4v16"/><path d="M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2"/><path d="M9 20h6"/>',
  },
  number: {
    icon: HashIcon,
    svg: '<path d="M4 9h16"/><path d="M4 15h16"/><path d="M10 3 8 21"/><path d="M16 3l-2 18"/>',
  },
  boolean: {
    icon: ToggleLeftIcon,
    svg: '<rect width="20" height="12" x="2" y="6" rx="6"/><circle cx="8" cy="12" r="2"/>',
  },
  json: {
    icon: BracesIcon,
    svg: '<path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1"/><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"/>',
  },
  datetime: {
    icon: CalendarIcon,
    svg: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  },
  uuid: {
    icon: FingerprintIcon,
    svg: '<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/><path d="M2 12a10 10 0 0 1 18-6"/><path d="M2 16h.01"/><path d="M21.8 16c.2-2 .131-5.354 0-6"/><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/><path d="M8.65 22c.21-.66.45-1.32.57-2"/><path d="M9 6.8a6 6 0 0 1 9 5.2v2"/>',
  },
  primaryKey: {
    icon: PrimaryKeyIcon,
    svg: '<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r="1"/>',
  },
  foreignKey: {
    icon: ForeignKeyIcon,
    svg: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  },
};

function iconKey(column: DataGridColumn): ColumnIconKey {
  if (column.primaryKey) {
    return "primaryKey";
  }
  return column.foreignKey ? "foreignKey" : column.type;
}

export function columnIcon(column: DataGridColumn): Icon {
  return columnIcons[iconKey(column)].icon;
}

export function headerIconName(column: DataGridColumn): string {
  return `dbrew-${iconKey(column)}`;
}

export const headerIcons: SpriteMap = Object.fromEntries(
  Object.entries(columnIcons).map(([name, { svg: body }]) => [
    `dbrew-${name}`,
    ({ bgColor }: { bgColor: string }) =>
      `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${bgColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
  ]),
);
