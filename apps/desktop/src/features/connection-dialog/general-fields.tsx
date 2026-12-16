import { z } from "zod";
import type { Environment } from "@/bindings.gen.ts";
import { FormField } from "@/components/form-field.tsx";
import { TextField } from "@/components/text-field.tsx";
import { environmentDotColors } from "@/components/environment-colors.ts";
import { FormSection } from "@/components/form-section.tsx";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group.tsx";
import type { Project } from "@/features/connections/types.ts";
import type { ConnectionDraft } from "@/features/connection-dialog/connection-draft.ts";
import { cn } from "@/lib/utils.ts";

const environments: { value: Environment; label: string; pressed: string }[] = [
  { value: "development", label: "Development", pressed: "aria-pressed:bg-success/15" },
  { value: "testing", label: "Testing", pressed: "aria-pressed:bg-warning/15" },
  { value: "production", label: "Production", pressed: "aria-pressed:bg-destructive/15" },
];

const environmentSchema = z.enum(["development", "testing", "production"]);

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
        <FormField id="connection-project" label="Project">
          <Select
            items={projectItems}
            value={draft.projectId ?? ""}
            onValueChange={(value) => {
              onChange({ projectId: value || null });
            }}
          >
            <SelectTrigger id="connection-project" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {projectItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </FormField>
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
            const parsed = environmentSchema.safeParse(value[0]);
            onChange({ environment: parsed.success ? parsed.data : null });
          }}
        >
          {environments.map((environment) => (
            <ToggleGroupItem
              key={environment.value}
              value={environment.value}
              className={cn("gap-2", environment.pressed)}
            >
              <span
                aria-hidden
                className={cn("size-2 rounded-full", environmentDotColors[environment.value])}
              />
              {environment.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </FormField>
    </FormSection>
  );
}
