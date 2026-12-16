import { FormField } from "@/components/form-field.tsx";
import { FormSection } from "@/components/form-section.tsx";
import { PasswordInput } from "@/components/password-input.tsx";
import { TextField } from "@/components/text-field.tsx";
import {
  type ConnectionDraft,
  type DraftErrors,
  type SavedSecrets,
  secretHint,
} from "@/features/connection-dialog/connection-draft.ts";
import { SaveSecretCheckbox } from "@/features/connection-dialog/save-secret-checkbox.tsx";

export type ServerFieldsProps = {
  draft: ConnectionDraft;
  saved: SavedSecrets;
  errors: DraftErrors;
  onChange: (changes: Partial<ConnectionDraft>) => void;
};

export function ServerFields({
  draft,
  saved,
  errors,
  onChange,
}: ServerFieldsProps): React.JSX.Element {
  return (
    <>
      <FormSection title="Server">
        <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
          <TextField
            id="connection-host"
            label="Host"
            placeholder="localhost"
            value={draft.host}
            error={errors.host}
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
        <TextField
          id="connection-database"
          label="Database"
          value={draft.database}
          onValueChange={(database) => {
            onChange({ database });
          }}
        />
      </FormSection>
      <FormSection title="Authentication">
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <TextField
            id="connection-username"
            label="User"
            value={draft.username}
            onValueChange={(username) => {
              onChange({ username });
            }}
          />
          <FormField
            id="connection-password"
            label="Password"
            description={secretHint(draft.savePassword, saved.password)}
          >
            <PasswordInput
              id="connection-password"
              value={draft.password}
              disabled={!draft.savePassword}
              onChange={(event) => {
                onChange({ password: event.target.value });
              }}
            />
            <SaveSecretCheckbox
              id="connection-save-password"
              label="Save Password"
              checked={draft.savePassword}
              onCheckedChange={(savePassword) => {
                onChange({ savePassword, password: savePassword ? draft.password : "" });
              }}
            />
          </FormField>
        </div>
      </FormSection>
    </>
  );
}
