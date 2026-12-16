import type { EngineInfo } from "@/bindings.gen.ts";
import { FormSection } from "@/components/form-section.tsx";
import { SelectField } from "@/components/select-field.tsx";

export type AuthFieldsProps = {
  engine: EngineInfo;
  method: string | null;
  onMethodChange: (method: string) => void;
  children: React.ReactNode;
};

export function AuthFields({
  engine,
  method,
  onMethodChange,
  children,
}: AuthFieldsProps): React.JSX.Element {
  const methods = engine.authMethods.map((entry) => ({ value: entry.id, label: entry.label }));
  const hasFields = engine.authMethods.some(
    (entry) => entry.id === method && entry.fields.length > 0,
  );

  return (
    <FormSection title="Authentication">
      {methods.length > 1 && (
        <SelectField
          id="connection-auth-method"
          label="Method"
          items={methods}
          value={method ?? ""}
          triggerClassName="sm:w-56"
          onValueChange={onMethodChange}
        />
      )}
      {hasFields && <div className="grid items-start gap-4 sm:grid-cols-2">{children}</div>}
    </FormSection>
  );
}
