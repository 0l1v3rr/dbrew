import type { ForeignKey } from "@/bindings.gen.ts";
import { TABLE_WIDTH } from "@/features/diagram/diagram-scene.ts";
import type { Point } from "@/features/diagram/viewport.ts";

export type LayoutBox = { id: string; height: number };

const GAP_X = 120;
const GAP_Y = 40;
const ASPECT = 1.6;

type Links = Map<string, Set<string>>;

function link(links: Links, from: string, to: string): void {
  const set = links.get(from) ?? new Set<string>();
  set.add(to);
  links.set(from, set);
}

/** The column of every related table: a table sits right of the tables it references. */
function rankTables(ids: readonly string[], parents: Links, children: Links): Map<string, number> {
  const ranks = new Map<string, number>();
  const visiting = new Set<string>();

  const rankOf = (id: string): number => {
    const known = ranks.get(id);
    if (known !== undefined) {
      return known;
    }
    if (visiting.has(id)) {
      return -1;
    }
    visiting.add(id);
    let rank = 0;
    for (const parent of parents.get(id) ?? []) {
      rank = Math.max(rank, rankOf(parent) + 1);
    }
    visiting.delete(id);
    ranks.set(id, rank);
    return rank;
  };

  ids.forEach(rankOf);
  for (const id of ids) {
    if (!parents.has(id)) {
      const nearest = Math.min(...[...(children.get(id) ?? [])].map(rankOf));
      ranks.set(id, Math.max(0, nearest - 1));
    }
  }
  return ranks;
}

function stack(boxes: readonly LayoutBox[], limit: number): LayoutBox[][] {
  const columns: LayoutBox[][] = [];
  let height = 0;
  for (const box of boxes) {
    const column = columns.at(-1);
    if (!column || height + box.height > limit) {
      columns.push([box]);
      height = box.height + GAP_Y;
    } else {
      column.push(box);
      height += box.height + GAP_Y;
    }
  }
  return columns;
}

function area(boxes: readonly LayoutBox[]): number {
  return boxes.reduce((sum, box) => sum + (TABLE_WIDTH + GAP_X) * (box.height + GAP_Y), 0);
}

/**
 * Related tables go in columns from the referenced to the referencing ones, each column ordered
 * like the tables it points to. Tables without relations fill rows below.
 */
export function layoutTables(
  boxes: readonly LayoutBox[],
  keys: readonly ForeignKey[],
): Map<string, Point> {
  const known = new Set(boxes.map((box) => box.id));
  const parents: Links = new Map();
  const children: Links = new Map();
  for (const key of keys) {
    if (key.table !== key.references && known.has(key.table) && known.has(key.references)) {
      link(parents, key.table, key.references);
      link(children, key.references, key.table);
    }
  }

  const related = boxes.filter((box) => parents.has(box.id) || children.has(box.id));
  const alone = boxes.filter((box) => !parents.has(box.id) && !children.has(box.id));
  const ranks = rankTables(
    related.map((box) => box.id),
    parents,
    children,
  );
  const tallest = Math.max(0, ...boxes.map((box) => box.height));
  const limit = Math.max(tallest, Math.sqrt(area(related) / ASPECT));

  const positions = new Map<string, Point>();
  const middle = new Map<string, number>();
  let x = 0;
  let bottom = 0;
  const lastRank = Math.max(-1, ...ranks.values());
  for (let rank = 0; rank <= lastRank; rank += 1) {
    const pull = (id: string): number => {
      const placed = [...(parents.get(id) ?? []), ...(children.get(id) ?? [])].flatMap(
        (other) => middle.get(other) ?? [],
      );
      return placed.length === 0 ? 0 : placed.reduce((sum, y) => sum + y, 0) / placed.length;
    };
    const ordered = related
      .filter((box) => ranks.get(box.id) === rank)
      .map((box) => ({ box, pull: pull(box.id) }))
      .sort((a, b) => a.pull - b.pull)
      .map(({ box }) => box);
    for (const column of stack(ordered, limit)) {
      const height = column.reduce((sum, box) => sum + box.height + GAP_Y, -GAP_Y);
      let y = -height / 2;
      for (const box of column) {
        positions.set(box.id, { x, y });
        middle.set(box.id, y + box.height / 2);
        y += box.height + GAP_Y;
      }
      bottom = Math.max(bottom, height / 2);
      x += TABLE_WIDTH + GAP_X;
    }
  }

  const rowWidth = Math.max(x, Math.sqrt(area(alone) * ASPECT));
  let rowX = 0;
  let rowY = related.length === 0 ? 0 : bottom + GAP_Y * 2;
  let rowHeight = 0;
  for (const box of alone) {
    if (rowX > 0 && rowX + TABLE_WIDTH > rowWidth) {
      rowX = 0;
      rowY += rowHeight + GAP_Y;
      rowHeight = 0;
    }
    positions.set(box.id, { x: rowX, y: rowY });
    rowX += TABLE_WIDTH + GAP_Y;
    rowHeight = Math.max(rowHeight, box.height);
  }
  return positions;
}
