import { CircleSlashIcon } from "lucide-react";
import { useRef } from "react";
import { dayOfText, withDay } from "@/components/data-grid/date-text.ts";
import type { CalendarMode } from "@/components/data-grid/types.ts";
import { Button } from "@/components/ui/button.tsx";
import { Calendar } from "@/components/ui/calendar.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";

export type DateCellEditorProps = {
  label: string;
  mode: CalendarMode;
  text: string;
  nullable: boolean;
  onChange: (text: string) => void;
  onSave: (text: string) => void;
  onCancel: () => void;
};

/**
 * The text of a date with a calendar under it. The calendar changes only the day, so a time keeps
 * its fraction and zone, and what no calendar shows ("infinity") can be typed.
 */
export function DateCellEditor({
  label,
  mode,
  text,
  nullable,
  onChange,
  onSave,
  onCancel,
}: DateCellEditorProps): React.JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const day = dayOfText(text);

  return (
    <Popover
      open
      onOpenChange={(_open, { reason }) => {
        // The popover keeps this key from the grid, which handles the other ways out.
        if (reason === "escape-key") {
          onCancel();
        }
      }}
    >
      <PopoverTrigger
        nativeButton={false}
        render={<div aria-hidden className="pointer-events-none absolute inset-0" />}
      />
      <input
        ref={input}
        autoFocus
        aria-label={label}
        value={text}
        placeholder={mode === "day" ? "2027-01-31" : "2027-01-31 12:00:00"}
        spellCheck={false}
        autoComplete="off"
        className="relative w-full min-w-44 bg-transparent px-2.5 py-1 font-mono outline-none placeholder:text-muted-foreground"
        onChange={(event) => {
          onChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            content.current?.querySelector<HTMLElement>("td button[tabindex='0']")?.focus();
          }
        }}
      />
      <PopoverContent
        ref={content}
        align="start"
        initialFocus={false}
        finalFocus={false}
        className="click-outside-ignore w-auto gap-0 p-0"
        onKeyDown={(event) => {
          // The grid saves on Enter; here it picks the day.
          if (event.key === "Enter") {
            event.stopPropagation();
          }
        }}
      >
        <Calendar
          key={day?.toDateString()}
          mode="single"
          weekStartsOn={1}
          selected={day}
          defaultMonth={day}
          onSelect={(next) => {
            const picked = withDay(text, next ?? day ?? new Date(), mode);
            if (mode === "day") {
              onSave(picked);
            } else {
              onChange(picked);
              input.current?.focus();
            }
          }}
        />
        {nullable && (
          <div className="border-t p-2">
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => {
                onSave("");
              }}
            >
              <CircleSlashIcon data-icon="inline-start" />
              Set NULL
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
