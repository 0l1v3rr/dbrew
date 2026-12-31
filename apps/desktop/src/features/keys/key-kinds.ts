import {
  BracesIcon,
  CircleDotIcon,
  ListIcon,
  ListOrderedIcon,
  ShapesIcon,
  TableProperties,
  TypeIcon,
  WavesIcon,
} from "lucide-react";
import type { KeyKind } from "@/features/keys/api.ts";

export const keyKinds: Record<
  KeyKind,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  string: { label: "String", icon: TypeIcon },
  list: { label: "List", icon: ListIcon },
  set: { label: "Set", icon: ShapesIcon },
  hash: { label: "Hash", icon: TableProperties },
  sortedSet: { label: "Sorted Set", icon: ListOrderedIcon },
  stream: { label: "Stream", icon: WavesIcon },
  json: { label: "JSON", icon: BracesIcon },
  other: { label: "Other", icon: CircleDotIcon },
};

const kinds: KeyKind[] = ["string", "list", "set", "hash", "sortedSet", "stream", "json", "other"];

export const allKinds = "all";

export const keyKindOptions = [
  { label: "All Types", value: allKinds },
  ...kinds.map((kind) => ({ label: keyKinds[kind].label, value: kind })),
];

export function toKeyKind(value: string): KeyKind | null {
  return kinds.find((kind) => kind === value) ?? null;
}
