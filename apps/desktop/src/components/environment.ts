import type { Environment } from "@/bindings.gen.ts";

export type EnvironmentDetails = {
  label: string;
  shortLabel: string;
  dot: string;
  pressed: string;
};

export const environments: readonly Environment[] = ["development", "testing", "production"];

export const environmentDetails: Record<Environment, EnvironmentDetails> = {
  development: {
    label: "Development",
    shortLabel: "dev",
    dot: "bg-success",
    pressed: "aria-pressed:bg-success/15",
  },
  testing: {
    label: "Testing",
    shortLabel: "test",
    dot: "bg-warning",
    pressed: "aria-pressed:bg-warning/15",
  },
  production: {
    label: "Production",
    shortLabel: "prod",
    dot: "bg-destructive",
    pressed: "aria-pressed:bg-destructive/15",
  },
};
