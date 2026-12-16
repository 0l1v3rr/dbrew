import { cva, type VariantProps } from "class-variance-authority";
import { siMysql, siPostgresql, siRedis, siSqlite, type SimpleIcon } from "simple-icons";
import type { Engine } from "@/bindings.gen.ts";
import { cn } from "@/lib/utils.ts";

const logos: Record<Engine, SimpleIcon> = {
  postgres: siPostgresql,
  mysql: siMysql,
  sqlite: siSqlite,
  redis: siRedis,
};

const engineIconVariants = cva(
  "inline-flex shrink-0 items-center justify-center text-white shadow-xs ring-1 ring-black/10 ring-inset",
  {
    variants: {
      size: {
        sm: "size-4 rounded-[4px] [&>svg]:size-2.5",
        md: "size-6 rounded-md [&>svg]:size-3.5",
        lg: "size-9 rounded-lg [&>svg]:size-5",
      },
    },
    defaultVariants: {
      size: "md",
    },
  },
);

export type EngineIconProps = VariantProps<typeof engineIconVariants> & {
  engine: Engine;
  className?: string;
};

export function EngineIcon({ engine, size, className }: EngineIconProps): React.JSX.Element {
  const logo = logos[engine];

  return (
    <span
      role="img"
      aria-label={logo.title}
      className={cn(engineIconVariants({ size }), className)}
      style={{ backgroundColor: `#${logo.hex}` }}
    >
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d={logo.path} />
      </svg>
    </span>
  );
}
