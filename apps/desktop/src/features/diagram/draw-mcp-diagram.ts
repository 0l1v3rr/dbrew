import { readDataUrl } from "@/lib/read-data-url.ts";
import { readTokenColor } from "@/lib/theme-tokens.ts";
import { toSchemaNodes } from "@/features/connections/to-schema-nodes.ts";
import { loadDiagramFonts } from "@/features/diagram/diagram-fonts.ts";
import { imageScale, MAX_SIDE, renderDiagramImage } from "@/features/diagram/diagram-image.ts";
import { layoutTables } from "@/features/diagram/diagram-layout.ts";
import {
  type DiagramLayout,
  toDiagramTables,
  visibleTables,
} from "@/features/diagram/diagram-model.ts";
import {
  buildScene,
  type Scene,
  sceneBounds,
  tableHeight,
} from "@/features/diagram/diagram-scene.ts";
import { buildDiagramTheme } from "@/features/diagram/paint-diagram.ts";
import type { McpDiagram, McpDrawing } from "@/features/mcp/api.ts";

/** AI clients scale down a larger image, or refuse it. */
const PREVIEW_SIDE = 2000;

/** Below it the 12 px text of a table is under 8 px in the image. */
const READABLE_SCALE = 0.65;

/** `layout` is the one of the user's own diagram. It fits only a drawing of every table. */
export function mcpDiagramScene(request: McpDiagram, layout: DiagramLayout | null): Scene {
  const { schema, keys, details } = request;
  const own = request.allTables ? layout : null;
  const tables = visibleTables(
    toDiagramTables(toSchemaNodes(schema), keys, details),
    own?.hiddenTables ?? [],
    request.keysOnly ?? own?.keysOnly ?? false,
  );
  const automatic = layoutTables(
    tables.map((table) => ({ id: table.id, height: tableHeight(table.columns.length) })),
    keys,
  );
  return buildScene(tables, (id) => own?.positions[id] ?? automatic.get(id), keys);
}

export function isPreviewReadable(scene: Scene): boolean {
  const bounds = sceneBounds(scene.tables);
  return bounds !== null && imageScale(bounds, PREVIEW_SIDE) >= READABLE_SCALE;
}

export async function drawMcpDiagram(
  request: McpDiagram,
  layout: DiagramLayout | null,
): Promise<McpDrawing> {
  const scene = mcpDiagramScene(request, layout);
  await loadDiagramFonts();
  const theme = buildDiagramTheme(readTokenColor);
  const [image, preview] = await Promise.all(
    [MAX_SIDE, PREVIEW_SIDE].map(async (side) => {
      const url = await readDataUrl(await renderDiagramImage(scene, theme, side));
      return url.slice(url.indexOf(",") + 1);
    }),
  );
  if (image === undefined || preview === undefined) {
    throw new Error("Could not draw the diagram.");
  }
  return { image, preview, readable: isPreviewReadable(scene), tables: scene.tables.length };
}
