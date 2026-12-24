import { cn } from "@/lib/utils.ts";

/** A name that leads somewhere else in the Structure tab. */
export function StructureLink({
  className,
  ...props
}: Omit<React.ComponentProps<"button">, "type">): React.JSX.Element {
  return (
    <button
      type="button"
      className={cn(
        "rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    />
  );
}
