import { toast } from "@/components/ui/toast.tsx";
import { errorMessage } from "@/lib/error-message.ts";

export async function copyText(text: string, label = text): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast.add({ title: `Copied ${label}`, type: "success" });
  } catch (error) {
    toast.add({ title: "Could not copy", description: errorMessage(error), type: "error" });
  }
}
