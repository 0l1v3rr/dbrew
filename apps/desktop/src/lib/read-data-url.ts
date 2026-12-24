import { z } from "zod";

export async function readDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = z.string().safeParse(reader.result);
      if (result.success) {
        resolve(result.data);
      } else {
        reject(new Error("Could not read the image."));
      }
    };
    reader.onerror = () => {
      reject(new Error("Could not read the image."));
    };
    reader.readAsDataURL(blob);
  });
}
