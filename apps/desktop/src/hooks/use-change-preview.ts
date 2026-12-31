import { useEffect, useEffectEvent, useState } from "react";
import { errorMessage } from "@/lib/error-message.ts";

const typingPause = 150;

type Preview<T> = { change: T; text: string | null; error: string | null };

export type ChangePreviewState = {
  /** What the change will run as it is now; null until it is there. */
  text: string | null;
  /** The last text that was written, to show until the next one is there. */
  shown: string | null;
  error: string | null;
};

/** The SQL or the commands of a change, loaded again when it does. Pass a memoized change. */
export function useChangePreview<T>(
  load: (change: T) => Promise<string>,
  change: T | null,
): ChangePreviewState {
  const [preview, setPreview] = useState<Preview<T> | null>(null);
  const start = useEffectEvent(load);

  useEffect(() => {
    if (change === null) {
      return;
    }

    let active = true;
    const timer = setTimeout(() => {
      start(change).then(
        (text) => {
          if (active) {
            setPreview({ change, text, error: null });
          }
        },
        (error: unknown) => {
          if (active) {
            setPreview({ change, text: null, error: errorMessage(error) });
          }
        },
      );
    }, typingPause);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [change]);

  if (change === null) {
    return { text: null, shown: null, error: null };
  }
  return {
    text: preview?.change === change ? preview.text : null,
    shown: preview?.text ?? null,
    error: preview?.error ?? null,
  };
}
