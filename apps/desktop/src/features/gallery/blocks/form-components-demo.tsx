import { useState } from "react";
import { ChoiceCard } from "@/components/choice-cards/choice-card.tsx";
import { ChoiceCardGroup } from "@/components/choice-cards/choice-card-group.tsx";
import { ComingSoonBadge } from "@/components/coming-soon-badge.tsx";
import { FormField } from "@/components/form-field.tsx";
import { FormSection } from "@/components/form-section.tsx";
import { NameCombobox } from "@/components/name-combobox.tsx";
import { DateField } from "@/components/date-field.tsx";
import { NewPasswordField } from "@/components/new-password-field.tsx";
import { PasswordInput } from "@/components/password-input.tsx";
import { SuggestInput } from "@/components/suggest-input.tsx";
import { SwitchField } from "@/components/switch-field.tsx";
import { TextField } from "@/components/text-field.tsx";

const formats = [
  { value: "csv", label: "CSV", hint: "Spreadsheets" },
  { value: "json", label: "JSON", hint: "APIs and scripts" },
  { value: "sql", label: "SQL", hint: "INSERT statements" },
  { value: "parquet", label: "Parquet", hint: "Analytics tools", comingSoon: true },
];

const columnTypes = ["bigint", "integer", "text", "varchar(255)", "timestamptz", "jsonb"];
const columnNames = ["id", "customer_id", "status", "placed_at", "note"];

export function FormComponentsDemo(): React.JSX.Element {
  const [format, setFormat] = useState("csv");
  const [expires, setExpires] = useState("2027-01-31");
  const [newPassword, setNewPassword] = useState("");
  const [host, setHost] = useState("db.shop.internal");
  const [port, setPort] = useState("54320a");
  const [columnType, setColumnType] = useState("varchar(255)");
  const [column, setColumn] = useState("customer_id");
  const [readOnly, setReadOnly] = useState(true);

  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <ChoiceCardGroup
        label="Export format"
        value={format}
        onValueChange={setFormat}
        className="grid-cols-2 sm:grid-cols-4"
      >
        {formats.map((entry) => (
          <ChoiceCard
            key={entry.value}
            value={entry.value}
            label={entry.label}
            disabled={entry.comingSoon}
            className="relative pt-8 pb-4"
          >
            {entry.comingSoon && <ComingSoonBadge className="absolute top-2 right-2" />}
            <span className="text-sm font-medium text-foreground">{entry.label}</span>
            {entry.hint}
          </ChoiceCard>
        ))}
      </ChoiceCardGroup>
      <FormSection title="Server">
        <div className="grid items-start gap-4 sm:grid-cols-[1fr_7rem]">
          <TextField id="demo-host" label="Host" value={host} onValueChange={setHost} />
          <TextField
            id="demo-port"
            label="Port"
            value={port}
            error={/^\d+$/.test(port) ? undefined : "Use 1 to 65535."}
            onValueChange={setPort}
          />
        </div>
        <FormField id="demo-password" label="Password" description="Stored in the system keychain.">
          <PasswordInput id="demo-password" defaultValue="hunter2" />
        </FormField>
        <DateField
          id="demo-expires"
          label="Expires"
          emptyLabel="No Expiration"
          description="DateField: a day from the calendar, or none."
          value={expires}
          onValueChange={setExpires}
        />
        <NewPasswordField
          id="demo-new-password"
          label="New Password"
          description="NewPasswordField: type one, or generate one and copy it."
          value={newPassword}
          onValueChange={setNewPassword}
        />
        <SwitchField
          label="Read Only"
          description="Refuse writes on this connection."
          checked={readOnly}
          onCheckedChange={setReadOnly}
        />
      </FormSection>
      <FormSection title="Database Names and Types">
        <FormField
          id="demo-type"
          label="Type"
          description="SuggestInput: suggests values and takes any other, like numeric(10,2)."
        >
          <SuggestInput
            id="demo-type"
            className="font-mono"
            suggestions={columnTypes}
            value={columnType}
            onValueChange={setColumnType}
          />
        </FormField>
        <FormField
          id="demo-column"
          label="Column"
          description="NameCombobox: picks one name from a list that can be searched."
        >
          <NameCombobox
            id="demo-column"
            label="Column"
            empty="No columns found."
            className="h-9 flex-none"
            names={columnNames}
            value={column}
            onValueChange={setColumn}
          />
        </FormField>
      </FormSection>
    </div>
  );
}
