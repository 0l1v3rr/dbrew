import { useEffect, useRef } from "react";

export type PixelSnapProps = React.ComponentProps<"div"> & {
  revision: unknown;
};

export function PixelSnap({ revision, ...props }: PixelSnapProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    const parent = element?.parentElement;
    if (!element || !parent) {
      return;
    }

    const snap = (): void => {
      const { left, top } = parent.getBoundingClientRect();
      const ratio = window.devicePixelRatio;
      const shift = (value: number): number => Math.round(value * ratio) / ratio - value;
      element.style.translate = `${String(shift(left))}px ${String(shift(top))}px`;
    };

    const observer = new ResizeObserver(snap);
    observer.observe(parent);
    return () => {
      observer.disconnect();
    };
  }, [revision]);

  return <div ref={ref} {...props} />;
}
