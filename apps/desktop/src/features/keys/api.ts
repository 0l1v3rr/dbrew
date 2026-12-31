import { isTauri } from "@tauri-apps/api/core";
import {
  commands,
  type EntryChange as AnyEntryChange,
  type KeyChange_Deserialize,
  type KeyContent_Serialize,
  type KeyEntry as AnyKeyEntry,
  type KeyKind as AnyKeyKind,
  type KeyPage_Serialize,
  type KeyValue_Serialize,
} from "@/bindings.gen.ts";
import { demoCommands, demoKey, demoKeys } from "@/features/keys/demo-keys.ts";

export type KeyKind = AnyKeyKind;
export type KeyEntry = AnyKeyEntry;
export type KeyPage = KeyPage_Serialize;
export type KeyValue = KeyValue_Serialize;
export type KeyContent = KeyContent_Serialize;
export type KeyChange = KeyChange_Deserialize;
export type EntryChange = AnyEntryChange;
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

/** The commands of a change, for the user to read. */
export async function keyChangeCommands(connectionId: string, change: KeyChange): Promise<string> {
  return isTauri() ? commands.keyChangeCommands(connectionId, change) : demoCommands(change);
}

/** Makes a change. Nothing runs when its commands would not be the ones that were shown. */
export async function changeKey(
  connectionId: string,
  change: KeyChange,
  shown: string,
): Promise<void> {
  if (isTauri()) {
    await commands.changeKey(connectionId, change, shown);
  }
}
