import { useEffect, useEffectEvent, useState } from "react";
import { errorMessage } from "@/lib/error-message.ts";

export type PagesOptions<T> = {
  /** What is loaded: another subject starts from nothing. */
  subject: string;
  /** Another number loads the same subject again. */
  version?: number;
  load: (cursor: string | null) => Promise<T>;
  /** Puts the next page after everything loaded before. */
  merge: (all: T, page: T) => T;
  cursorOf: (data: T) => string | null;
};

export type Pages<T> = {
  /** Every page so far. Stays while the same subject loads again. */
  data: T | null;
  /** When the last page came, as `Date.now()`. */
  loadedAt: number;
  error: string | null;
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  loadMore: () => void;
  reload: () => void;
};

type State<T> = {
  subject: string;
  request: string;
  data: T | null;
  loadedAt: number;
  error: string | null;
};

/** Something that comes in pages, each with the cursor of the next one. */
export function usePages<T>({
  subject,
  version = 0,
  load,
  merge,
  cursorOf,
}: PagesOptions<T>): Pages<T> {
  const [state, setState] = useState<State<T> | null>(null);
  const [reloads, setReloads] = useState(0);
  const [loadingMore, setLoadingMore] = useState<string | null>(null);
  const request = `${String(version)}.${String(reloads)} ${subject}`;
  const start = useEffectEvent(() => load(null));

  useEffect(() => {
    let active = true;
    start().then(
      (data) => {
        if (active) {
          setState({ subject, request, data, loadedAt: Date.now(), error: null });
        }
      },
      (error: unknown) => {
        if (active) {
          setState({
            subject,
            request,
            data: null,
            loadedAt: Date.now(),
            error: errorMessage(error),
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [subject, request]);

  const data = state?.subject === subject ? state.data : null;
  const current = state?.request === request;
  const cursor = data === null ? null : cursorOf(data);

  const loadMore = (): void => {
    if (!current || cursor === null || loadingMore === request) {
      return;
    }
    const update = (change: (loaded: State<T>) => Partial<State<T>>): void => {
      setLoadingMore((running) => (running === request ? null : running));
      setState((loaded) =>
        loaded?.request === request ? { ...loaded, ...change(loaded) } : loaded,
      );
    };
    setLoadingMore(request);
    load(cursor).then(
      (page) => {
        update((loaded) => ({
          data: loaded.data === null ? page : merge(loaded.data, page),
          loadedAt: Date.now(),
          error: null,
        }));
      },
      (error: unknown) => {
        update(() => ({ error: errorMessage(error) }));
      },
    );
  };

  return {
    data,
    loadedAt: state?.loadedAt ?? 0,
    error: current ? state.error : null,
    loading: !current,
    loadingMore: loadingMore === request,
    hasMore: cursor !== null,
    loadMore,
    reload: () => {
      setReloads((count) => count + 1);
    },
  };
}
