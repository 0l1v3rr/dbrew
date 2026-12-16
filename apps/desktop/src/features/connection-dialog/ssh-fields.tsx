import { z } from "zod";
import { FormSection } from "@/components/form-section.tsx";
import { SecretField } from "@/components/secret-field.tsx";
import { SelectField } from "@/components/select-field.tsx";
import { TextField } from "@/components/text-field.tsx";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import {
  type DraftErrors,
  type SavedSecrets,
  type SshDraft,
  type SshMethod,
  secretHint,
} from "@/features/connection-dialog/connection-draft.ts";
import { PathField } from "@/features/connection-dialog/path-field.tsx";

const methods: { value: SshMethod; label: string }[] = [
  { value: "password", label: "Password" },
  { value: "publicKey", label: "Public Key" },
  { value: "agent", label: "SSH Agent" },
];

const methodSchema = z.enum(["password", "publicKey", "agent"]);

export type SshFieldsProps = {
  ssh: SshDraft;
  saved: SavedSecrets;
  errors: DraftErrors;
  onChange: (changes: Partial<SshDraft>) => void;
};

export function SshFields({ ssh, saved, errors, onChange }: SshFieldsProps): React.JSX.Element {
  function saveCredentials(checked: boolean): void {
    onChange({
      saveCredentials: checked,
      password: checked ? ssh.password : "",
      passphrase: checked ? ssh.passphrase : "",
    });
  }

  return (
    <>
      <FormSection>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="ssh-enabled">Connect Through SSH</FieldLabel>
            <FieldDescription>
              Open a tunnel to a bastion host first, then reach the database from there.
            </FieldDescription>
          </FieldContent>
          <Switch
            id="ssh-enabled"
            checked={ssh.enabled}
            onCheckedChange={(enabled) => {
              onChange({ enabled });
            }}
          />
        </Field>
      </FormSection>
      {ssh.enabled && (
        <>
          <FormSection title="SSH Server">
            <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
              <TextField
                id="ssh-host"
                label="Host"
                placeholder="bastion.example.com"
                value={ssh.host}
                error={errors["ssh.host"]}
                onValueChange={(host) => {
                  onChange({ host });
                }}
              />
              <TextField
                id="ssh-port"
                label="Port"
                inputMode="numeric"
                value={ssh.port}
                error={errors["ssh.port"]}
                onValueChange={(port) => {
                  onChange({ port });
                }}
              />
            </div>
            <TextField
              id="ssh-username"
              label="User"
              value={ssh.username}
              error={errors["ssh.username"]}
              onValueChange={(username) => {
                onChange({ username });
              }}
            />
          </FormSection>
          <FormSection title="SSH Authentication">
            <SelectField
              id="ssh-method"
              label="Method"
              items={methods}
              value={ssh.method}
              triggerClassName="sm:w-56"
              onValueChange={(value) => {
                const parsed = methodSchema.safeParse(value);
                if (parsed.success) {
                  onChange({ method: parsed.data });
                }
              }}
            />
            {ssh.method === "password" && (
              <SecretField
                id="ssh-password"
                label="Password"
                value={ssh.password}
                saveLabel="Save Credentials"
                save={ssh.saveCredentials}
                description={secretHint(ssh.saveCredentials, saved.sshPassword)}
                onValueChange={(password) => {
                  onChange({ password });
                }}
                onSaveChange={saveCredentials}
              />
            )}
            {ssh.method === "publicKey" && (
              <div className="grid items-start gap-4 sm:grid-cols-2">
                <PathField
                  id="ssh-key-path"
                  pickerTitle="Choose the Private Key"
                  pickerHomeFolder=".ssh"
                  label="Private Key"
                  placeholder="~/.ssh/id_ed25519"
                  value={ssh.keyPath}
                  error={errors["ssh.keyPath"]}
                  onValueChange={(keyPath) => {
                    onChange({ keyPath });
                  }}
                />
                <SecretField
                  id="ssh-passphrase"
                  label="Passphrase"
                  value={ssh.passphrase}
                  saveLabel="Save Credentials"
                  save={ssh.saveCredentials}
                  description={
                    ssh.saveCredentials && !saved.sshPassphrase
                      ? "Only if the key has one."
                      : secretHint(ssh.saveCredentials, saved.sshPassphrase)
                  }
                  onValueChange={(passphrase) => {
                    onChange({ passphrase });
                  }}
                  onSaveChange={saveCredentials}
                />
              </div>
            )}
            {ssh.method === "agent" && (
              <FieldDescription>
                Uses the keys loaded in your running SSH agent (SSH_AUTH_SOCK), for example
                1Password or ssh-add.
              </FieldDescription>
            )}
          </FormSection>
        </>
      )}
    </>
  );
}
