import { cva, type VariantProps } from "class-variance-authority";
import mariadbDarkLogo from "@/assets/engines/mariadb-dark.svg";
import mariadbLogo from "@/assets/engines/mariadb.svg";
import mysqlDarkLogo from "@/assets/engines/mysql-dark.svg";
import mysqlLogo from "@/assets/engines/mysql.svg";
import postgresLogo from "@/assets/engines/postgres.svg";
import redisLogo from "@/assets/engines/redis.svg";
import sqliteLogo from "@/assets/engines/sqlite.svg";
import type { Engine } from "@/bindings.gen.ts";
import { useDarkMode } from "@/hooks/use-dark-mode.ts";
import { cn } from "@/lib/utils.ts";

const logos: Record<Engine, { src: string; darkSrc?: string; label: string }> = {
  postgres: { src: postgresLogo, label: "PostgreSQL" },
  mysql: { src: mysqlLogo, darkSrc: mysqlDarkLogo, label: "MySQL" },
  mariadb: { src: mariadbLogo, darkSrc: mariadbDarkLogo, label: "MariaDB" },
  sqlite: { src: sqliteLogo, label: "SQLite" },
  redis: { src: redisLogo, label: "Redis" },
};

const engineIconVariants = cva("shrink-0 object-contain select-none", {
  variants: {
    size: {
      sm: "size-4",
      md: "size-5",
      lg: "size-8",
    },
  },
  defaultVariants: {
    size: "md",
  },
});

export type EngineIconProps = VariantProps<typeof engineIconVariants> & {
  engine: Engine;
  className?: string;
};

export function EngineIcon({ engine, size, className }: EngineIconProps): React.JSX.Element {
  const dark = useDarkMode();
  const logo = logos[engine];

  return (
    <img
      src={dark && logo.darkSrc ? logo.darkSrc : logo.src}
      alt={logo.label}
      draggable={false}
      className={cn(engineIconVariants({ size }), className)}
    />
  );
}
