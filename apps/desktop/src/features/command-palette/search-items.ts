export type Searchable = {
  label: string;
  /** What else finds the item: the name of its connection and schema. */
  detail?: string;
  /** Finds the item too, but is not shown. */
  keywords?: string;
};

/** How well a label matches, best first; null when a word is nowhere in the item. */
function rank(
  { label, detail = "", keywords = "" }: Searchable,
  words: readonly string[],
): number | null {
  const name = label.toLowerCase();
  const all = `${detail} ${keywords} ${label}`.toLowerCase();
  if (!words.every((word) => all.includes(word))) {
    return null;
  }

  const inName = words.filter((word) => name.includes(word));
  if (inName.length === 0) {
    return 3;
  }
  if (inName.includes(name)) {
    return 0;
  }
  return inName.some((word) => name.startsWith(word)) ? 1 : 2;
}

/** The items that have every word of the query, the best matches first. */
export function searchItems<T extends Searchable>(items: readonly T[], query: string): T[] {
  const words = query
    .toLowerCase()
    .split(/[\s./]+/)
    .filter((word) => word !== "");

  return items
    .flatMap((item) => {
      const found = rank(item, words);
      return found === null ? [] : [{ item, found }];
    })
    .sort((a, b) => a.found - b.found)
    .map(({ item }) => item);
}
