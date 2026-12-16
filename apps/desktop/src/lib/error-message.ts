import { z } from "zod";

const messageSchema = z.object({ message: z.string() });

export function errorMessage(error: unknown): string {
  const parsed = messageSchema.safeParse(error);
  return parsed.success ? parsed.data.message : String(error);
}
