import { TimerIcon } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { formatTimeLeft } from "@/features/keys/key-model.ts";

export type KeyTtlProps = {
  /** When the key expires, as `Date.now()`. */
  expiresAt: number;
  onExpire: () => void;
};

/** The time a key has left, counting down. */
export function KeyTtl({ expiresAt, onExpire }: KeyTtlProps): React.JSX.Element {
  const [now, setNow] = useState(() => Date.now());
  const expire = useEffectEvent(onExpire);

  useEffect(() => {
    const timer = setInterval(() => {
      const next = Date.now();
      setNow(next);
      if (next >= expiresAt) {
        clearInterval(timer);
        expire();
      }
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [expiresAt]);

  return (
    <span
      title={`Expires ${new Date(expiresAt).toLocaleString("en-US")}`}
      className="flex shrink-0 items-center gap-1 text-warning tabular-nums"
    >
      <TimerIcon aria-hidden className="size-3.5" />
      {formatTimeLeft(Math.max(0, expiresAt - now))}
    </span>
  );
}
