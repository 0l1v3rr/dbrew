import { Checkbox } from "@/components/ui/checkbox.tsx";

export type GrantCheckboxProps = {
  label: string;
  /** Where a tick comes from, or why it cannot be changed. */
  description?: string;
  checked: boolean;
  indeterminate?: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
};

/** A box in a list of permissions or roles, dimmed when it cannot be changed here. */
export function GrantCheckbox({
  label,
  description,
  ...props
}: GrantCheckboxProps): React.JSX.Element {
  return (
    // The input a form would submit is not painted: thousands of them take most of a second.
    <span className="flex justify-center [&_input]:hidden">
      <Checkbox
        aria-label={label}
        aria-description={description}
        className="data-disabled:cursor-not-allowed data-disabled:opacity-40"
        {...props}
      />
    </span>
  );
}
