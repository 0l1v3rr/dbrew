import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import { FormField, type FormFieldProps } from "@/components/form-field.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Calendar } from "@/components/ui/calendar.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import { formatDay, fromDay, toDay } from "@/lib/day.ts";
import { cn } from "@/lib/utils.ts";

export type DateFieldProps = Omit<FormFieldProps, "children"> & {
  /** "2027-01-31", or empty for no day. */
  value: string;
  /** What no day means: "No Expiration". It shows in the field and picks no day in the calendar. */
  emptyLabel: string;
  onValueChange: (value: string) => void;
};

/** A day picked from a calendar, or none. */
export function DateField({
  id,
  value,
  emptyLabel,
  onValueChange,
  ...field
}: DateFieldProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const day = fromDay(value);
  const pick = (next: string): void => {
    onValueChange(next);
    setOpen(false);
  };

  return (
    <FormField id={id} {...field}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              id={id}
              type="button"
              variant="outline"
              className={cn("w-full justify-between font-normal", !day && "text-muted-foreground")}
            />
          }
        >
          {day ? formatDay(day) : emptyLabel}
          <CalendarIcon data-icon="inline-end" className="text-muted-foreground" />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto gap-0 p-0">
          <Calendar
            mode="single"
            weekStartsOn={1}
            selected={day}
            defaultMonth={day}
            onSelect={(next) => {
              pick(next ? toDay(next) : value);
            }}
          />
          <div className="border-t p-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              disabled={!day}
              onClick={() => {
                pick("");
              }}
            >
              {emptyLabel}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </FormField>
  );
}
