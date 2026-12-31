import { isTauri } from "@tauri-apps/api/core";
import {
  commands,
  type KeyContent_Serialize,
  type KeyEntry as AnyKeyEntry,
  type KeyKind as AnyKeyKind,
  type KeyPage_Serialize,
  type KeyValue_Serialize,
} from "@/bindings.gen.ts";
import { demoKey, demoKeys } from "@/features/keys/demo-keys.ts";

export type KeyKind = AnyKeyKind;
export type KeyEntry = AnyKeyEntry;
export type KeyPage = KeyPage_Serialize;
export type KeyValue = KeyValue_Serialize;
export type KeyContent = KeyContent_Serialize;
export type KeyRows = Extract<KeyContent, { type: "rows" }>;
export type KeyText = Extract<KeyContent, { type: "text" }>;

export async function loadKeys(
  connectionId: string,
  filter: string,
  kind: KeyKind | null,
  cursor: string | null,
): Promise<KeyPage> {
  return isTauri()
    ? commands.loadKeys(connectionId, { filter, kind, cursor })
    : demoKeys(filter, kind, cursor);
}

export async function loadKey(
  connectionId: string,
  key: string,
  cursor: string | null,
): Promise<KeyValue> {
  return isTauri() ? commands.loadKey(connectionId, key, cursor) : demoKey(key, cursor);
}
