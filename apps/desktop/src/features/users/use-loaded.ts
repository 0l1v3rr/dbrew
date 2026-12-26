import { useEffect, useEffectEvent, useState } from "react";
import { errorMessage } from "@/lib/error-message.ts";

export type Loaded<T> = {
  /** Stays while the same subject loads again. */
  data: T | null;
  error: string | null;
  loading: boolean;
};

type State<T> = { subject: string; reloads: number; data: T | null; error: string | null };

/** What `load` gives for a subject, read again when the subject changes or `reloads` goes up. */
export function useLoaded<T>(subject: string, reloads: number, load: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<State<T> | null>(null);
  const start = useEffectEvent(load);

  useEffect(() => {
    let active = true;
    start().then(
      (data) => {
        if (active) {
          setState({ subject, reloads, data, error: null });
        }
      },
      (error: unknown) => {
        if (active) {
          setState({ subject, reloads, data: null, error: errorMessage(error) });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [subject, reloads]);

  const same = state?.subject === subject;
  const current = same && state.reloads === reloads;
  return {
    data: same ? state.data : null,
    error: current ? state.error : null,
    loading: !current,
  };
}
