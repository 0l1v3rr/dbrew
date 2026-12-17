import {
  BracesIcon,
  CalendarIcon,
  CircleDotIcon,
  EyeIcon,
  FolderIcon,
  FunctionSquareIcon,
  HashIcon,
  KeyRoundIcon,
  LinkIcon,
  TableIcon,
  ToggleLeftIcon,
  TypeIcon,
} from "lucide-react";
import type { ColumnKey, DataKind } from "@/bindings.gen.ts";

export const schemaIcons = {
  schema: FolderIcon,
  folder: FolderIcon,
  table: TableIcon,
  view: EyeIcon,
  function: FunctionSquareIcon,
};

export const keyIcons: Record<ColumnKey, typeof KeyRoundIcon> = {
  primary: KeyRoundIcon,
  foreign: LinkIcon,
};

export const dataIcons: Record<DataKind, typeof KeyRoundIcon> = {
  number: HashIcon,
  text: TypeIcon,
  date: CalendarIcon,
  bool: ToggleLeftIcon,
  json: BracesIcon,
  other: CircleDotIcon,
};
