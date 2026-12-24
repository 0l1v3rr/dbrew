import { isTauri } from "@tauri-apps/api/core";
import {
  commands,
  type SchemaStructure_Serialize,
  type StructureChange,
  type TableStructure_Serialize,
} from "@/bindings.gen.ts";
import {
  demoChangeSql,
  demoSchemaStructure,
  demoTableStructure,
} from "@/features/structure/demo-structure.ts";

export type SchemaStructure = SchemaStructure_Serialize;
export type TableStructure = TableStructure_Serialize;
export type StructureSupport = SchemaStructure["support"];
export type RelationSummary = SchemaStructure["relations"][number];

export async function loadSchemaStructure(
  connectionId: string,
  schemaId: string,
): Promise<SchemaStructure> {
  return isTauri()
    ? commands.loadSchemaStructure(connectionId, schemaId)
    : demoSchemaStructure(schemaId);
}

export async function loadTableStructure(
  connectionId: string,
  tableId: string,
): Promise<TableStructure> {
  return isTauri()
    ? commands.loadTableStructure(connectionId, tableId)
    : demoTableStructure(tableId);
}

/** The SQL of a change, for the user to read before it runs. */
export async function structureChangeSql(
  connectionId: string,
  change: StructureChange,
): Promise<string> {
  return isTauri() ? commands.structureChangeSql(connectionId, change) : demoChangeSql(change);
}
