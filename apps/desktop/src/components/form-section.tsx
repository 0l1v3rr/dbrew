import { FieldLegend, FieldSet } from "@/components/ui/field.tsx";

export type FormSectionProps = {
  title?: string;
  children: React.ReactNode;
};

export function FormSection({ title, children }: FormSectionProps): React.JSX.Element {
  return (
    <FieldSet className="gap-0">
      {title && <FieldLegend variant="label">{title}</FieldLegend>}
      <div className="flex flex-col divide-y rounded-xl border bg-inset *:px-4 *:py-4">
        {children}
      </div>
    </FieldSet>
  );
}
