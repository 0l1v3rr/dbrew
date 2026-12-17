import { useState } from "react";
import { ChoiceCard } from "@/components/choice-cards/choice-card.tsx";
import { ChoiceCardGroup } from "@/components/choice-cards/choice-card-group.tsx";
import { ComingSoonBadge } from "@/components/coming-soon-badge.tsx";
import { FormField } from "@/components/form-field.tsx";
import { FormSection } from "@/components/form-section.tsx";
import { PasswordInput } from "@/components/password-input.tsx";
import { SwitchField } from "@/components/switch-field.tsx";
import { TextField } from "@/components/text-field.tsx";

const formats = [
  { value: "csv", label: "CSV", hint: "Spreadsheets" },
  { value: "json", label: "JSON", hint: "APIs and scripts" },
  { value: "sql", label: "SQL", hint: "INSERT statements" },
  { value: "parquet", label: "Parquet", hint: "Analytics tools", comingSoon: true },
];

export function FormComponentsDemo(): React.JSX.Element {
  const [format, setFormat] = useState("csv");
  const [host, setHost] = useState("db.shop.internal");
  const [port, setPort] = useState("54320a");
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
        <SwitchField
          label="Read Only"
          description="Refuse writes on this connection."
          checked={readOnly}
          onCheckedChange={setReadOnly}
        />
      </FormSection>
    </div>
  );
}
