import type { Environment } from "@/bindings.gen.ts";

export const environmentDotColors: Record<Environment, string> = {
  development: "bg-success",
  testing: "bg-warning",
  production: "bg-destructive",
};
