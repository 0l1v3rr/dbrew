import { SettingsRow } from "@/features/settings/settings-row.tsx";
import type { SettingsItem } from "@/features/settings/settings-items.tsx";
import { SettingsSection } from "@/features/settings/settings-section.tsx";

export type SettingsItemsPageProps = {
  items: SettingsItem[];
};

export function SettingsItemsPage({ items }: SettingsItemsPageProps): React.JSX.Element {
  const sections = new Map<string, SettingsItem[]>();
  for (const item of items) {
    sections.set(item.section, [...(sections.get(item.section) ?? []), item]);
  }

  return (
    <>
      {[...sections].map(([section, sectionItems]) => (
        <SettingsSection key={section} title={section}>
          {sectionItems.map((item) => (
            <SettingsRow
              key={item.title}
              title={item.title}
              description={item.description}
              stacked={item.stacked}
            >
              {item.control}
            </SettingsRow>
          ))}
        </SettingsSection>
      ))}
    </>
  );
}
