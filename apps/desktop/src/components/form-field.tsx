import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field.tsx";
import { cn } from "@/lib/utils.ts";

export type FormFieldProps = {
  id: string;
  label: string;
  error?: string;
  description?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
};

export function FormField({
  id,
  label,
  error,
  description,
  className,
  children,
}: FormFieldProps): React.JSX.Element {
  return (
    <Field
      data-invalid={error ? true : undefined}
      className={cn(
        "gap-2 [&>[data-slot=field-label]]:w-fit [&>[data-slot=field]]:w-fit",
        className,
      )}
    >
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children}
      {error ? (
        <FieldError id={`${id}-error`}>{error}</FieldError>
      ) : (
        description && <FieldDescription>{description}</FieldDescription>
      )}
    </Field>
  );
}
