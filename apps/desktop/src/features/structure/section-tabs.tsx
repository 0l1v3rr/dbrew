import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";

export type Section<Id extends string> = {
  id: Id;
  label: string;
  /** Null while it is not known, or where a number says nothing. */
  count: number | null;
};

export type SectionTabsProps<Id extends string> = {
  label: string;
  sections: readonly Section<Id>[];
  value: Id;
  onValueChange: (section: Id) => void;
  /** What can be done in the open section. */
  children?: React.ReactNode;
};

/** The second bar of the Structure tab: what to look at on the left, its actions on the right. */
export function SectionTabs<Id extends string>({
  label,
  sections,
  value,
  onValueChange,
  children,
}: SectionTabsProps<Id>): React.JSX.Element {
  return (
    <div className="@container flex h-10 shrink-0 items-center gap-3 px-1.5">
      <Tabs
        value={value}
        onValueChange={(next) => {
          const section = sections.find((entry) => entry.id === next);
          if (section) {
            onValueChange(section.id);
          }
        }}
        className="no-scrollbar h-full min-w-0 overflow-x-auto"
      >
        <TabsList
          aria-label={label}
          variant="line"
          className="p-0 group-data-horizontal/tabs:h-full"
        >
          {sections.map((section) => (
            <TabsTrigger
              key={section.id}
              value={section.id}
              className="h-full flex-none rounded-none px-2 text-[13px] after:bg-primary group-data-horizontal/tabs:after:bottom-0"
            >
              {section.label}{" "}
              {section.count !== null && (
                <span className="text-[11px] font-normal text-muted-foreground tabular-nums">
                  {section.count.toLocaleString("en-US")}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className="ml-auto flex shrink-0 items-center gap-1">{children}</div>
    </div>
  );
}
