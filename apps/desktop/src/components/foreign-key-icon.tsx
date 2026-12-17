import { LinkIcon, type LucideProps } from "lucide-react";
import { cn } from "@/lib/utils.ts";

export function ForeignKeyIcon({ className, ...props }: LucideProps): React.JSX.Element {
  return <LinkIcon className={cn(className, "text-foreign-key")} {...props} />;
}
