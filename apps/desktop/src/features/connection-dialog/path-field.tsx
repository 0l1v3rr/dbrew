import { FolderOpenIcon } from "lucide-react";
import { FormField, type FormFieldProps } from "@/components/form-field.tsx";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { pickFile } from "@/features/connection-dialog/api.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type PathFieldProps = Omit<FormFieldProps, "children"> & {
  value: string;
  placeholder?: string;
  pickerTitle: string;
  pickerHomeFolder?: string;
  onValueChange: (value: string) => void;
};

export function PathField({
  id,
  label,
  error,
  description,
  className,
  value,
  placeholder,
  pickerTitle,
  pickerHomeFolder,
  onValueChange,
}: PathFieldProps): React.JSX.Element {
  function browse(): void {
    pickFile(pickerTitle, pickerHomeFolder)
      .then((path) => {
        if (path) {
          onValueChange(path);
        }
      })
      .catch((cause: unknown) => {
        toast.add({
          title: "Could not open the file picker",
          description: errorMessage(cause),
          type: "error",
        });
      });
  }

  return (
    <FormField id={id} label={label} error={error} description={description} className={className}>
      <InputGroup>
        <InputGroupInput
          id={id}
          value={value}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => {
            onValueChange(event.target.value);
          }}
        />
        <InputGroupAddon align="inline-end">
          <Tooltip>
            <TooltipTrigger
              render={<InputGroupButton size="icon-xs" aria-label="Choose File" onClick={browse} />}
            >
              <FolderOpenIcon />
            </TooltipTrigger>
            <TooltipContent>Choose file</TooltipContent>
          </Tooltip>
        </InputGroupAddon>
      </InputGroup>
    </FormField>
  );
}
