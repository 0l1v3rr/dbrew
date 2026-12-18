import type { AiAccess } from "@/bindings.gen.ts";

export const aiAccessOptions: { value: AiAccess; label: string }[] = [
  { value: "none", label: "No Access" },
  { value: "schema", label: "Schema Only" },
  { value: "read", label: "Read" },
  { value: "write", label: "Read and Write" },
];

export function toAiAccess(value: string): AiAccess | undefined {
  return aiAccessOptions.find((option) => option.value === value)?.value;
}
