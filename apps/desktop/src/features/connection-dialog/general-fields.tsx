import { FormField } from "@/components/form-field.tsx";
import { TextField } from "@/components/text-field.tsx";
import { environmentDetails, environments } from "@/components/environment.ts";
import { FormSection } from "@/components/form-section.tsx";
import { SelectField } from "@/components/select-field.tsx";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group.tsx";
import type { Project } from "@/features/connections/types.ts";
import type { ConnectionDraft } from "@/features/connection-dialog/connection-draft.ts";
import { cn } from "@/lib/utils.ts";

export type GeneralFieldsProps = {
  draft: ConnectionDraft;
  defaultName: string;
  projects: Project[];
  onChange: (changes: Partial<ConnectionDraft>) => void;
};

export function GeneralFields({
  draft,
  defaultName,
  projects,
  onChange,
}: GeneralFieldsProps): React.JSX.Element {
  const projectItems = [
    { value: "", label: "No Project" },
    ...projects.map((project) => ({ value: project.id, label: project.name })),
  ];

  return (
    <FormSection title="Details">
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <TextField
          id="connection-name"
          label="Name"
          placeholder={defaultName || "Connection name"}
          description="Leave empty to use the database name."
          value={draft.name}
          onValueChange={(name) => {
            onChange({ name });
          }}
        />
        <SelectField
          id="connection-project"
          label="Project"
          items={projectItems}
          value={draft.projectId ?? ""}
          onValueChange={(value) => {
            onChange({ projectId: value || null });
          }}
        />
      </div>
      <FormField
        id="connection-environment"
        label="Environment"
        description="Production connections are marked red everywhere. Click again to clear."
      >
        <ToggleGroup
          id="connection-environment"
          variant="outline"
          size="sm"
          spacing={0}
          value={draft.environment ? [draft.environment] : []}
          onValueChange={(value) => {
            onChange({
              environment: environments.find((environment) => environment === value[0]) ?? null,
            });
          }}
        >
          {environments.map((environment) => {
            const details = environmentDetails[environment];
            return (
              <ToggleGroupItem
                key={environment}
                value={environment}
                className={cn("gap-2", details.pressed)}
              >
                <span aria-hidden className={cn("size-2 rounded-full", details.dot)} />
                {details.label}
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
      </FormField>
    </FormSection>
  );
}
