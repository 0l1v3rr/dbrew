import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PixelSnap } from "@/components/data-grid/pixel-snap.tsx";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import type { DiagramTable } from "@/features/diagram/diagram-model.ts";
import { highlightFor, hitTest, type Hover, type Scene } from "@/features/diagram/diagram-scene.ts";
import { DiagramTooltip } from "@/features/diagram/diagram-tooltip.tsx";
import { type DiagramTheme, paintDiagram } from "@/features/diagram/paint-diagram.ts";
import {
  type Point,
  type Size,
  toWorld,
  type Viewport,
  zoomAt,
} from "@/features/diagram/viewport.ts";
import { cn } from "@/lib/utils.ts";

export type DiagramCanvasProps = {
  scene: Scene;
  view: Viewport;
  size: Size;
  theme: DiagramTheme;
  label: string;
  onResize: (size: Size) => void;
  onViewChange: (view: Viewport) => void;
  onTableDrag: (tableId: string, position: Point) => void;
  onTableDrop: () => void;
  onOpenTable: (table: DiagramTable) => void;
  menu: (table: DiagramTable | null) => React.ReactNode;
};

type Gesture =
  | { kind: "pan"; last: Point }
  | { kind: "table"; tableId: string; grip: Point; start: Point; moved: boolean };

const EDGE_REACH = 6;
const DRAG_THRESHOLD = 3;
const MAX_WHEEL_STEP = 50;

function sameHover(a: Hover | null, b: Hover | null): boolean {
  if (a === null || b === null || a.kind !== b.kind) {
    return a === b;
  }
  if (a.kind === "edge") {
    return b.kind === "edge" && a.index === b.index;
  }
  return b.kind === "table" && a.tableId === b.tableId && a.column === b.column;
}

export function DiagramCanvas({
  scene,
  view,
  size,
  theme,
  label,
  onResize,
  onViewChange,
  onTableDrag,
  onTableDrop,
  onOpenTable,
  menu,
}: DiagramCanvasProps): React.JSX.Element {
  const container = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const pinch = useRef(1);
  const latestView = useRef(view);
  const [hover, setHover] = useState<Hover | null>(null);
  const [moving, setMoving] = useState(false);
  const [menuTable, setMenuTable] = useState<DiagramTable | null>(null);
  const highlight = useMemo(() => highlightFor(scene, hover), [scene, hover]);

  useLayoutEffect(() => {
    latestView.current = view;
  });

  const local = (event: { clientX: number; clientY: number }): Point => {
    const box = container.current?.getBoundingClientRect();
    return { x: event.clientX - (box?.left ?? 0), y: event.clientY - (box?.top ?? 0) };
  };

  const changeView = (next: Viewport): void => {
    latestView.current = next;
    onViewChange(next);
  };

  const tableAt = (event: { clientX: number; clientY: number }): DiagramTable | null => {
    const hit = hitTest(scene, toWorld(latestView.current, local(event)), 0);
    return hit?.kind === "table"
      ? (scene.tables.find((entry) => entry.table.id === hit.tableId)?.table ?? null)
      : null;
  };

  const resized = useEffectEvent(onResize);
  const wheeled = useEffectEvent((event: WheelEvent) => {
    event.preventDefault();
    const current = latestView.current;
    if (event.ctrlKey || event.metaKey) {
      const step = Math.min(MAX_WHEEL_STEP, Math.max(-MAX_WHEEL_STEP, event.deltaY));
      changeView(zoomAt(current, Math.exp(-step * 0.01), local(event)));
    } else {
      changeView({ ...current, x: current.x - event.deltaX, y: current.y - event.deltaY });
    }
  });
  // Safari and the macOS webview report a trackpad pinch as gesture events, not as a wheel.
  const pinched = useEffectEvent((event: Event) => {
    event.preventDefault();
    if (event.type === "gesturestart") {
      pinch.current = latestView.current.zoom;
      return;
    }
    if (
      "scale" in event &&
      typeof event.scale === "number" &&
      "clientX" in event &&
      typeof event.clientX === "number" &&
      "clientY" in event &&
      typeof event.clientY === "number"
    ) {
      const current = latestView.current;
      const factor = (pinch.current * event.scale) / current.zoom;
      changeView(
        zoomAt(current, factor, local({ clientX: event.clientX, clientY: event.clientY })),
      );
    }
  });

  useEffect(() => {
    const element = container.current;
    if (!element) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry) {
        resized({ width: entry.contentRect.width, height: entry.contentRect.height });
      }
    });
    observer.observe(element);
    element.addEventListener("wheel", wheeled, { passive: false });
    element.addEventListener("gesturestart", pinched);
    element.addEventListener("gesturechange", pinched);
    return () => {
      observer.disconnect();
      element.removeEventListener("wheel", wheeled);
      element.removeEventListener("gesturestart", pinched);
      element.removeEventListener("gesturechange", pinched);
    };
  }, []);

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext("2d");
    if (!element || !ctx || size.width === 0 || size.height === 0) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      const ratio = window.devicePixelRatio;
      const width = Math.round(size.width * ratio);
      const height = Math.round(size.height * ratio);
      if (element.width !== width || element.height !== height) {
        element.width = width;
        element.height = height;
        element.style.width = `${String(width / ratio)}px`;
        element.style.height = `${String(height / ratio)}px`;
      }
      paintDiagram(ctx, scene, { view, size, ratio, theme, highlight, dots: true });
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [scene, view, size, theme, highlight]);

  return (
    <ContextMenu>
      <ContextMenuTrigger
        ref={container}
        className={cn(
          "relative min-h-0 flex-1 touch-none overflow-hidden select-none",
          moving && "cursor-grabbing",
        )}
        onContextMenuCapture={(event) => {
          setMenuTable(tableAt(event));
        }}
        onPointerDown={(event) => {
          if (event.button !== 0 && event.button !== 1) {
            return;
          }
          event.currentTarget.setPointerCapture(event.pointerId);
          const start = { x: event.clientX, y: event.clientY };
          const world = toWorld(latestView.current, local(event));
          const hit = event.button === 0 ? hitTest(scene, world, 0) : null;
          const table =
            hit?.kind === "table"
              ? scene.tables.find((entry) => entry.table.id === hit.tableId)
              : undefined;
          if (table) {
            gesture.current = {
              kind: "table",
              tableId: table.table.id,
              grip: { x: world.x - table.x, y: world.y - table.y },
              start,
              moved: false,
            };
          } else {
            gesture.current = { kind: "pan", last: start };
            setMoving(true);
            setHover(null);
          }
        }}
        onPointerMove={(event) => {
          const current = gesture.current;
          const world = toWorld(latestView.current, local(event));
          if (current?.kind === "pan") {
            const { x, y, zoom } = latestView.current;
            changeView({
              x: x + event.clientX - current.last.x,
              y: y + event.clientY - current.last.y,
              zoom,
            });
            current.last = { x: event.clientX, y: event.clientY };
          } else if (current?.kind === "table") {
            const distance = Math.hypot(
              event.clientX - current.start.x,
              event.clientY - current.start.y,
            );
            if (current.moved || distance > DRAG_THRESHOLD) {
              current.moved = true;
              setMoving(true);
              onTableDrag(current.tableId, {
                x: world.x - current.grip.x,
                y: world.y - current.grip.y,
              });
            }
          } else {
            const next = hitTest(scene, world, EDGE_REACH / latestView.current.zoom);
            setHover((previous) => (sameHover(previous, next) ? previous : next));
          }
        }}
        onPointerUp={() => {
          if (gesture.current?.kind === "table" && gesture.current.moved) {
            onTableDrop();
          }
          gesture.current = null;
          setMoving(false);
        }}
        onPointerLeave={() => {
          if (gesture.current === null) {
            setHover(null);
          }
        }}
        onDoubleClick={(event) => {
          const table = tableAt(event);
          if (table) {
            onOpenTable(table);
          }
        }}
      >
        <PixelSnap revision={size} className="size-full">
          <canvas ref={canvas} role="img" aria-label={label} className="block" />
        </PixelSnap>
        {hover && !moving && (
          <DiagramTooltip
            key={hover.kind === "edge" ? hover.index : `${hover.tableId}\n${String(hover.column)}`}
            scene={scene}
            hover={hover}
            view={view}
            size={size}
          />
        )}
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-48">{menu(menuTable)}</ContextMenuContent>
    </ContextMenu>
  );
}
