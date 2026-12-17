import {
  BracesIcon,
  CalendarIcon,
  CircleDotIcon,
  EyeIcon,
  FolderIcon,
  FunctionSquareIcon,
  HashIcon,
  TableIcon,
  ToggleLeftIcon,
  TypeIcon,
} from "lucide-react";
import type { ColumnKey, DataKind } from "@/bindings.gen.ts";
import { ForeignKeyIcon } from "@/components/foreign-key-icon.tsx";
import { PrimaryKeyIcon } from "@/components/primary-key-icon.tsx";

type Icon = React.ComponentType<{ className?: string }>;

export const schemaIcons = {
  schema: FolderIcon,
  folder: FolderIcon,
  table: TableIcon,
  view: EyeIcon,
  function: FunctionSquareIcon,
};

export const keyIcons: Record<ColumnKey, Icon> = {
  primary: PrimaryKeyIcon,
  foreign: ForeignKeyIcon,
};

export const dataIcons: Record<DataKind, Icon> = {
  number: HashIcon,
  text: TypeIcon,
  date: CalendarIcon,
  bool: ToggleLeftIcon,
  json: BracesIcon,
  other: CircleDotIcon,
};
