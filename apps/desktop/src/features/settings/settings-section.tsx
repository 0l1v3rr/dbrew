export type SettingsSectionProps = {
  title?: string;
  children: React.ReactNode;
};

export function SettingsSection({ title, children }: SettingsSectionProps): React.JSX.Element {
  return (
    <section className="flex flex-col gap-3">
      {title && <h3 className="text-sm font-medium">{title}</h3>}
      <div className="flex flex-col divide-y rounded-xl border bg-card text-card-foreground">
        {children}
      </div>
    </section>
  );
}
