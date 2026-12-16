import { FormSection } from "@/components/form-section.tsx";
import type {
  ConnectionDraft,
  DraftErrors,
} from "@/features/connection-dialog/connection-draft.ts";
import { PathField } from "@/features/connection-dialog/path-field.tsx";

export type FileFieldsProps = {
  draft: ConnectionDraft;
  errors: DraftErrors;
  onChange: (changes: Partial<ConnectionDraft>) => void;
  children?: React.ReactNode;
};

export function FileFields({
  draft,
  errors,
  onChange,
  children,
}: FileFieldsProps): React.JSX.Element {
  return (
    <FormSection title="Database File">
      <PathField
        id="connection-path"
        pickerTitle="Choose the Database File"
        label="File Path"
        placeholder="/Users/me/projects/app/data.sqlite"
        value={draft.path}
        error={errors.path}
        onValueChange={(path) => {
          onChange({ path });
        }}
      />
      {children}
    </FormSection>
  );
}
