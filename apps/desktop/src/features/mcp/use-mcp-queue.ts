import { useCallback, useEffect, useRef, useState } from "react";
import { onMcpApprovalsChanged } from "@/features/mcp/api.ts";

export type McpQueue<T> = {
  items: T[];
  /** Takes the item off the list. False when it was taken before. */
  take: (id: number) => boolean;
};

export function useMcpQueue<T extends { id: number }>(load: () => Promise<T[]>): McpQueue<T> {
  const [items, setItems] = useState<T[]>([]);
  const taken = useRef(new Set<number>());

  useEffect(() => {
    let active = true;
    let stop: (() => void) | undefined;

    function refresh(): void {
      load().then(
        (next) => {
          if (active) {
            setItems(next.filter((item) => !taken.current.has(item.id)));
          }
        },
        () => undefined,
      );
    }

    refresh();
    onMcpApprovalsChanged(refresh).then(
      (unlisten) => {
        if (active) {
          stop = unlisten;
          refresh();
        } else {
          unlisten();
        }
      },
      () => undefined,
    );
    return () => {
      active = false;
      stop?.();
    };
  }, [load]);

  const take = useCallback((id: number): boolean => {
    if (taken.current.has(id)) {
      return false;
    }
    taken.current.add(id);
    setItems((current) => current.filter((item) => item.id !== id));
    return true;
  }, []);

  return { items, take };
}
