import { z } from "zod";

const maxIconBytes = 512 * 1024;

const iconFileSchema = z.object({
  type: z.string().startsWith("image/", "Pick an image file."),
  size: z.number().max(maxIconBytes, "The icon must be 512 KB or smaller."),
});

export async function readIconFile(file: File): Promise<string> {
  const checked = iconFileSchema.safeParse({ type: file.type, size: file.size });
  if (!checked.success) {
    throw new Error(checked.error.issues[0]?.message ?? "Invalid icon file.");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = z.string().safeParse(reader.result);
      if (result.success) {
        resolve(result.data);
      } else {
        reject(new Error("Could not read the icon file."));
      }
    };
    reader.onerror = () => {
      reject(new Error("Could not read the icon file."));
    };
    reader.readAsDataURL(file);
  });
}
