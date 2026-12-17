import { FormSection } from "@/components/form-section.tsx";
import { TextField } from "@/components/text-field.tsx";
import type {
  ConnectionDraft,
  DraftErrors,
} from "@/features/connection-dialog/connection-draft.ts";

export type ServerFieldsProps = {
  draft: ConnectionDraft;
  errors: DraftErrors;
  onChange: (changes: Partial<ConnectionDraft>) => void;
  children?: React.ReactNode;
};

export function ServerFields({
  draft,
  errors,
  onChange,
  children,
}: ServerFieldsProps): React.JSX.Element {
  return (
    <FormSection title="Server">
      <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
        <TextField
          id="connection-host"
          label="Host"
          placeholder="localhost"
          value={draft.host}
          error={errors.host}
          description={
            draft.ssh.enabled
              ? "As the SSH server sees it: localhost when the database runs on that server."
              : undefined
          }
          onValueChange={(host) => {
            onChange({ host });
          }}
        />
        <TextField
          id="connection-port"
          label="Port"
          inputMode="numeric"
          value={draft.port}
          error={errors.port}
          onValueChange={(port) => {
            onChange({ port });
          }}
        />
      </div>
      {children}
    </FormSection>
  );
}
