import { cn } from "@/lib/utils.ts";

export type CodeBlockProps = {
  children: React.ReactNode;
  className?: string;
};

export function CodeBlock({ children, className }: CodeBlockProps): React.JSX.Element {
  return (
    <pre
      className={cn(
        "overflow-auto rounded-md border bg-background px-3 py-2 font-mono text-xs wrap-anywhere whitespace-pre-wrap select-text",
        className,
      )}
    >
      {children}
    </pre>
  );
}
