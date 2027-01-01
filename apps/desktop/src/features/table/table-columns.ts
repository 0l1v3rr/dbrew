import type { DataKind, TableColumn } from "@/bindings.gen.ts";
import type { CalendarMode, ColumnType, DataGridColumn } from "@/components/data-grid/types.ts";

export type ColumnSetting = {
  id: string;
  visible: boolean;
  pinned: boolean;
};

const types: Record<DataKind, ColumnType> = {
  number: "number",
  text: "text",
  date: "datetime",
  bool: "boolean",
  json: "json",
  other: "text",
};

export function defaultColumnSettings(columns: readonly TableColumn[]): ColumnSetting[] {
  return columns.map((column) => ({ id: column.name, visible: true, pinned: column.primaryKey }));
}

export function reconcileColumnSettings(
  settings: readonly ColumnSetting[] | null,
  columns: readonly TableColumn[],
): ColumnSetting[] {
  if (!settings) {
    return defaultColumnSettings(columns);
  }

  const names = new Set(columns.map((column) => column.name));
  const known = new Set(settings.map((setting) => setting.id));

  return [
    ...settings.filter((setting) => names.has(setting.id)),
    ...columns
      .filter((column) => !known.has(column.name))
      .map((column) => ({ id: column.name, visible: true, pinned: false })),
  ];
}

export function pinnedFirst(settings: readonly ColumnSetting[]): ColumnSetting[] {
  return [
    ...settings.filter((setting) => setting.pinned),
    ...settings.filter((setting) => !setting.pinned),
  ];
}

export function shownColumns(settings: readonly ColumnSetting[]): ColumnSetting[] {
  return pinnedFirst(settings).filter((setting) => setting.visible);
}

export function gridColumnType(kind: DataKind, dataType: string): ColumnType {
  return dataType === "uuid" ? "uuid" : types[kind];
}

/** A time or an interval has no day to pick. */
function calendarMode({ kind, dataType }: TableColumn): CalendarMode | undefined {
  if (kind !== "date") {
    return undefined;
  }
  return /^date$/i.test(dataType)
    ? "day"
    : /^(timestamp|datetime)/i.test(dataType)
      ? "dayTime"
      : undefined;
}

export function toGridColumn(column: TableColumn): DataGridColumn {
  return {
    id: column.name,
    title: column.name,
    type: gridColumnType(column.kind, column.dataType),
    primaryKey: column.primaryKey,
    foreignKey: column.foreignKey,
    readOnly: column.generated,
    hasDefault: column.hasDefault,
    nullable: column.nullable,
    values: column.values ?? undefined,
    calendar: calendarMode(column),
  };
}
