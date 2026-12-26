import { FilterIcon, SearchIcon } from "lucide-react";
import { useState } from "react";
import { OptionSelect } from "@/components/option-select.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox.tsx";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field.tsx";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group.tsx";
import { Input } from "@/components/ui/input.tsx";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group.tsx";
import { Slider } from "@/components/ui/slider.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { ConnectionFieldsDemo } from "@/features/gallery/blocks/connection-fields-demo.tsx";
import { FormComponentsDemo } from "@/features/gallery/blocks/form-components-demo.tsx";
import { GalleryExample } from "@/features/gallery/gallery-example.tsx";
import { GallerySection } from "@/features/gallery/gallery-section.tsx";

const tables = [
  "public.customers",
  "public.orders",
  "public.order_items",
  "public.products",
  "public.product_categories",
  "audit.events",
  "audit.login_attempts",
];

const columns = ["id", "customer_id", "status", "total", "created_at"];

const limitOptions = ["100", "500", "1000", "5000"].map((value) => ({
  value,
  label: `Limit ${Number(value).toLocaleString("en-US")}`,
}));

const exportFormats = [
  { value: "csv", label: "CSV", description: "Comma separated, with a header row." },
  { value: "json", label: "JSON", description: "An array of objects." },
  { value: "sql", label: "SQL INSERT", description: "Statements you can run elsewhere." },
];

export function InputsSection(): React.JSX.Element {
  const [rowLimit, setRowLimit] = useState(500);
  const [limit, setLimit] = useState("500");

  return (
    <GallerySection
      id="inputs"
      title="Inputs"
      description="Forms use FieldGroup and Field. Errors sit under the field, in plain words."
    >
      <GalleryExample
        title="Form Components"
        description="ChoiceCardGroup (a card that is not ready yet is disabled with a ComingSoonBadge), then a FormSection card with TextField, FormField, PasswordInput, NewPasswordField, DateField and SwitchField. Errors sit under the field."
      >
        <FormComponentsDemo />
      </GalleryExample>
      <GalleryExample
        title="Connection Fields"
        description="ConnectionField renders any field an engine declares: text, number, choice, file, toggle and secret (SecretField with its Save checkbox). The dialog never names an engine."
      >
        <ConnectionFieldsDemo />
      </GalleryExample>
      <div className="grid gap-6 md:grid-cols-2">
        <GalleryExample
          title="Search and Filter"
          description="Input groups with addons and shortcut hints."
        >
          <FieldGroup>
            <InputGroup>
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput placeholder="Search tables" />
              <InputGroupAddon align="inline-end">
                <Shortcut keys={["mod", "p"]} />
              </InputGroupAddon>
            </InputGroup>
            <InputGroup>
              <InputGroupAddon>
                <FilterIcon />
                <InputGroupText className="font-mono text-xs">WHERE</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                className="font-mono text-[13px]"
                placeholder="status = 'paid' AND total > 100"
              />
            </InputGroup>
          </FieldGroup>
        </GalleryExample>
        <GalleryExample title="Input States">
          <FieldGroup>
            <Input placeholder="Placeholder" aria-label="Placeholder example" />
            <Input disabled defaultValue="Disabled" aria-label="Disabled example" />
            <Field data-invalid>
              <Input aria-invalid defaultValue="localhost:99999" aria-label="Invalid example" />
              <FieldDescription>Invalid fields show the destructive ring.</FieldDescription>
            </Field>
          </FieldGroup>
        </GalleryExample>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <GalleryExample
          title="Combobox"
          description="Searchable lists, for example jumping to a table."
        >
          <Combobox items={tables}>
            <ComboboxInput placeholder="Open table" aria-label="Open table" />
            <ComboboxContent>
              <ComboboxEmpty>No tables found.</ComboboxEmpty>
              <ComboboxList>
                {(item: string) => (
                  <ComboboxItem key={item} value={item} className="font-mono text-[13px]">
                    {item}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        </GalleryExample>
        <GalleryExample
          title="Option Select"
          description="OptionSelect: a small select for a fixed list of text options."
        >
          <OptionSelect
            label="Row limit"
            options={limitOptions}
            value={limit}
            onValueChange={setLimit}
          />
        </GalleryExample>
        <GalleryExample title="Textarea">
          <Field>
            <FieldLabel htmlFor="snippet-notes">Snippet Notes</FieldLabel>
            <Textarea id="snippet-notes" placeholder="What does this query answer?" />
          </Field>
        </GalleryExample>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        <GalleryExample title="Checkboxes">
          <FieldSet>
            <FieldLegend variant="label">Visible Columns</FieldLegend>
            <FieldGroup className="gap-3">
              {columns.map((column, index) => (
                <Field key={column} orientation="horizontal">
                  <Checkbox id={`column-${column}`} defaultChecked={index !== 1} />
                  <FieldLabel
                    htmlFor={`column-${column}`}
                    className="font-mono text-[13px] font-normal"
                  >
                    {column}
                  </FieldLabel>
                </Field>
              ))}
            </FieldGroup>
          </FieldSet>
        </GalleryExample>
        <GalleryExample title="Radio Group">
          <FieldSet>
            <FieldLegend variant="label">Export Format</FieldLegend>
            <RadioGroup defaultValue="csv">
              {exportFormats.map((format) => (
                <Field key={format.value} orientation="horizontal">
                  <RadioGroupItem value={format.value} id={`format-${format.value}`} />
                  <div className="flex flex-col gap-0.5">
                    <FieldLabel htmlFor={`format-${format.value}`}>{format.label}</FieldLabel>
                    <FieldDescription>{format.description}</FieldDescription>
                  </div>
                </Field>
              ))}
            </RadioGroup>
          </FieldSet>
        </GalleryExample>
        <GalleryExample title="Slider">
          <Field>
            <div className="flex items-center justify-between">
              <FieldLabel>Default Row Limit</FieldLabel>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {rowLimit}
              </span>
            </div>
            <Slider
              value={rowLimit}
              min={100}
              max={5000}
              step={100}
              onValueChange={(value) => {
                if (typeof value === "number") {
                  setRowLimit(value);
                }
              }}
              aria-label="Default Row Limit"
            />
            <FieldDescription>Rows loaded per page in the data grid.</FieldDescription>
          </Field>
        </GalleryExample>
      </div>
    </GallerySection>
  );
}
