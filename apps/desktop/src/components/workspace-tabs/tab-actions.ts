export type TabsState<T> = {
  tabs: T[];
  activeId: string | null;
};

type Tab = {
  id: string;
  title: string;
};

export function closeTabs<T extends Tab>(
  { tabs, activeId }: TabsState<T>,
  keep: (tab: T) => boolean,
): TabsState<T> {
  const next = tabs.filter(keep);
  const activeKept = next.some((tab) => tab.id === activeId);
  return { tabs: next, activeId: activeKept ? activeId : (next.at(-1)?.id ?? null) };
}

export function duplicateTab<T extends Tab>(
  { tabs }: TabsState<T>,
  tab: T,
  id: string,
): TabsState<T> {
  return { tabs: [...tabs, { ...tab, id, title: `${tab.title} (copy)` }], activeId: id };
}
