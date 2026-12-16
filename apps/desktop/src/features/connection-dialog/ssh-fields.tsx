import { z } from "zod";
import { FormField } from "@/components/form-field.tsx";
import { FormSection } from "@/components/form-section.tsx";
import { PasswordInput } from "@/components/password-input.tsx";
import { TextField } from "@/components/text-field.tsx";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field.tsx";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import {
  type DraftErrors,
  type SavedSecrets,
  type SshDraft,
  type SshMethod,
  secretHint,
} from "@/features/connection-dialog/connection-draft.ts";
import { PathField } from "@/features/connection-dialog/path-field.tsx";
import { SaveSecretCheckbox } from "@/features/connection-dialog/save-secret-checkbox.tsx";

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
  const saveCredentials = (
    <SaveSecretCheckbox
      id="ssh-save-credentials"
      label="Save Credentials"
      checked={ssh.saveCredentials}
      onCheckedChange={(checked) => {
        onChange({
          saveCredentials: checked,
          password: checked ? ssh.password : "",
          passphrase: checked ? ssh.passphrase : "",
        });
      }}
    />
  );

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
            <FormField id="ssh-method" label="Method">
              <Select
                items={methods}
                value={ssh.method}
                onValueChange={(value) => {
                  const parsed = methodSchema.safeParse(value);
                  if (parsed.success) {
                    onChange({ method: parsed.data });
                  }
                }}
              >
                <SelectTrigger id="ssh-method" className="w-full sm:w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {methods.map((method) => (
                      <SelectItem key={method.value} value={method.value}>
                        {method.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </FormField>
            {ssh.method === "password" && (
              <FormField
                id="ssh-password"
                label="Password"
                description={secretHint(ssh.saveCredentials, saved.sshPassword)}
              >
                <PasswordInput
                  id="ssh-password"
                  value={ssh.password}
                  disabled={!ssh.saveCredentials}
                  onChange={(event) => {
                    onChange({ password: event.target.value });
                  }}
                />
                {saveCredentials}
              </FormField>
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
                <FormField
                  id="ssh-passphrase"
                  label="Passphrase"
                  description={
                    ssh.saveCredentials && !saved.sshPassphrase
                      ? "Only if the key has one."
                      : secretHint(ssh.saveCredentials, saved.sshPassphrase)
                  }
                >
                  <PasswordInput
                    id="ssh-passphrase"
                    value={ssh.passphrase}
                    disabled={!ssh.saveCredentials}
                    onChange={(event) => {
                      onChange({ passphrase: event.target.value });
                    }}
                  />
                  {saveCredentials}
                </FormField>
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
