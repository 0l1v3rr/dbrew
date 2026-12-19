import { isTauri } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { commands, type ForeignKey } from "@/bindings.gen.ts";
import { demoForeignKeys, demoTableDetails } from "@/features/demo/demo-schema.ts";
import type { TableDetails } from "@/features/diagram/diagram-model.ts";

export async function loadForeignKeys(connectionId: string): Promise<ForeignKey[]> {
  return isTauri() ? commands.loadForeignKeys(connectionId) : demoForeignKeys;
}

export async function loadTableDetails(connectionId: string): Promise<TableDetails[]> {
  return isTauri() ? commands.loadTableDetails(connectionId) : demoTableDetails;
}

/** Asks where to save the image and writes it there. Null when the user cancelled. */
export async function saveImage(name: string, image: Blob): Promise<string | null> {
  if (!isTauri()) {
    const url = URL.createObjectURL(image);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
    return name;
  }

  const path = await save({
    defaultPath: name,
    filters: [{ name: "PNG Image", extensions: ["png"] }],
  });
  if (path === null) {
    return null;
  }
  await commands.saveFile(path, [...new Uint8Array(await image.arrayBuffer())]);
  return path;
}
