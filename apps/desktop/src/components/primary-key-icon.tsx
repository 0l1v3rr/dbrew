import { KeyRoundIcon, type LucideProps } from "lucide-react";
import { cn } from "@/lib/utils.ts";

export function PrimaryKeyIcon({ className, ...props }: LucideProps): React.JSX.Element {
  return <KeyRoundIcon className={cn(className, "text-primary-key")} {...props} />;
}
