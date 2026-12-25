import { isTauri } from "@tauri-apps/api/core";
import {
  commands,
  type DatabaseOptions,
  type SchemaObjects_Serialize,
  type SchemaStructure_Serialize,
  type StructureChange,
  type TableStructure_Serialize,
} from "@/bindings.gen.ts";
import {
  demoChangeSql,
  demoDatabaseOptions,
  demoSchemaObjects,
  demoSchemaStructure,
  demoTableStructure,
} from "@/features/structure/demo-structure.ts";

export type SchemaStructure = SchemaStructure_Serialize;
export type SchemaObjects = SchemaObjects_Serialize;
export type Routine = NonNullable<SchemaObjects["routines"]>[number];
export type Trigger = SchemaObjects["triggers"][number];
export type EnumType = NonNullable<SchemaObjects["enums"]>[number];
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

/** The functions, triggers and enum types of a schema, with their source. */
export async function loadSchemaObjects(
  connectionId: string,
  schemaId: string,
): Promise<SchemaObjects> {
  return isTauri()
    ? commands.loadSchemaObjects(connectionId, schemaId)
    : demoSchemaObjects(schemaId);
}

export async function loadTableStructure(
  connectionId: string,
  tableId: string,
): Promise<TableStructure> {
  return isTauri()
    ? commands.loadTableStructure(connectionId, tableId)
    : demoTableStructure(tableId);
}

/** The encodings and collations a new database on the server of a connection can have. */
export async function loadDatabaseOptions(connectionId: string): Promise<DatabaseOptions> {
  return isTauri() ? commands.loadDatabaseOptions(connectionId) : demoDatabaseOptions;
}

/** The SQL of a change, for the user to read before it runs. */
export async function structureChangeSql(
  connectionId: string,
  change: StructureChange,
): Promise<string> {
  return isTauri() ? commands.structureChangeSql(connectionId, change) : demoChangeSql(change);
}
