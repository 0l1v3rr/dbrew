import { type RefObject, useEffect, useState } from "react";

/** The height of a `TreeViewItem` (`h-7`) and the gap under it. */
const rowHeight = 29;
/** Rows are added and removed in steps, so not every scrolled pixel draws the list again. */
const step = 20;
/** Fewer rows than this are always drawn: it is only worth it for a long list. */
export const longList = 300;

export type VisibleRows = {
  start: number;
  end: number;
  /** The space of the rows that are not drawn. */
  style: React.CSSProperties | undefined;
  scrollToRow: (index: number) => void;
};

function findViewport(list: HTMLElement | null): HTMLElement | null {
  return list?.closest<HTMLElement>("[data-slot=scroll-area-viewport]") ?? null;
}

/** Which rows of a long list are near the visible part of the `ScrollArea` around it. */
export function useVisibleRows(list: RefObject<HTMLElement | null>, count: number): VisibleRows {
  const [range, setRange] = useState({ start: 0, end: longList });
  const long = count > longList;

  useEffect(() => {
    const viewport = findViewport(list.current);
    if (!long || !viewport) {
      return;
    }
    const measure = (): void => {
      if (!list.current) {
        return;
      }
      const above = viewport.getBoundingClientRect().top - list.current.getBoundingClientRect().top;
      const first = Math.floor(above / rowHeight / step) - 1;
      const last = Math.ceil((above + viewport.clientHeight) / rowHeight / step) + 1;
      const start = Math.max(0, first * step);
      const end = Math.max(0, last * step);
      setRange((current) =>
        current.start === start && current.end === end ? current : { start, end },
      );
    };
    const resize = new ResizeObserver(measure);
    resize.observe(viewport);
    for (const child of viewport.children) {
      resize.observe(child);
    }
    viewport.addEventListener("scroll", measure, { passive: true });
    measure();
    return () => {
      resize.disconnect();
      viewport.removeEventListener("scroll", measure);
    };
  }, [list, long]);

  const scrollToRow = (index: number): void => {
    const viewport = findViewport(list.current);
    if (viewport && list.current) {
      const top =
        list.current.getBoundingClientRect().top -
        viewport.getBoundingClientRect().top +
        index * rowHeight;
      viewport.scrollTop += top - viewport.clientHeight / 2;
    }
  };

  if (!long) {
    return { start: 0, end: count, style: undefined, scrollToRow };
  }
  const start = Math.min(range.start, count);
  const end = Math.min(range.end, count);
  return {
    start,
    end,
    style: { paddingTop: start * rowHeight, paddingBottom: (count - end) * rowHeight },
    scrollToRow,
  };
}
