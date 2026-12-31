import {
  BracesIcon,
  CalendarIcon,
  CircleDotIcon,
  EyeIcon,
  FolderIcon,
  FunctionSquareIcon,
  HashIcon,
  KeyRoundIcon,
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
  keys: KeyRoundIcon,
};

export const keyIcons: Record<ColumnKey, Icon> = {
  primary: PrimaryKeyIcon,
  foreign: ForeignKeyIcon,
};

/** The colors of the Structure tab. The ones of the types are those of the SQL editor. */
export const schemaColors = {
  function: "text-syntax-function",
  procedure: "text-syntax-keyword",
  trigger: "text-warning",
};

export const dataColors: Record<DataKind, string> = {
  number: "text-syntax-number",
  text: "text-syntax-string",
  date: "text-syntax-operator",
  bool: "text-syntax-keyword",
  json: "text-syntax-type",
  other: "text-syntax-function",
};

export const dataIcons: Record<DataKind, Icon> = {
  number: HashIcon,
  text: TypeIcon,
  date: CalendarIcon,
  bool: ToggleLeftIcon,
  json: BracesIcon,
  other: CircleDotIcon,
};
