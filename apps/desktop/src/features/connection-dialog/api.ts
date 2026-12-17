import { isTauri } from "@tauri-apps/api/core";
import { homeDir, join } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";
import { commands, type TestOutcome } from "@/bindings.gen.ts";
import {
  type ConnectionInput,
  type ConnectionSecrets,
  DESKTOP_ONLY,
} from "@/features/connections/api.ts";

export async function testConnection(
  id: string | null,
  connection: ConnectionInput,
  secrets: ConnectionSecrets,
  ask: boolean,
  trustedHostKey: string | null,
): Promise<TestOutcome> {
  if (!isTauri()) {
    throw new Error(DESKTOP_ONLY);
  }

  return commands.testConnection(id, connection, secrets, ask, trustedHostKey);
}

export async function pickFile(title: string, homeFolder?: string): Promise<string | null> {
  if (!isTauri()) {
    return null;
  }

  const defaultPath = homeFolder ? await join(await homeDir(), homeFolder) : undefined;
  return open({ title, defaultPath, multiple: false, directory: false });
}
