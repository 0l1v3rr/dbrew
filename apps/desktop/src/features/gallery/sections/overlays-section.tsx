import {
  CopyIcon,
  DownloadIcon,
  EyeIcon,
  FileCodeIcon,
  FilterIcon,
  MoreHorizontalIcon,
  PanelRightIcon,
  PencilIcon,
  PlusIcon,
  TableIcon,
  Trash2Icon,
} from "lucide-react";
import { Shortcut } from "@/components/shortcut.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field.tsx";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card.tsx";
import { Input } from "@/components/ui/input.tsx";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet.tsx";
import { CommandPaletteDemo } from "@/features/gallery/blocks/command-palette-demo.tsx";
import { ConnectionForm } from "@/features/gallery/blocks/connection-form.tsx";
import { DropTableDialog } from "@/features/gallery/blocks/drop-table-dialog.tsx";
import { GalleryExample } from "@/features/gallery/gallery-example.tsx";
import { GallerySection } from "@/features/gallery/gallery-section.tsx";

const operators = [
  { label: "equals", value: "=" },
  { label: "not equal", value: "<>" },
  { label: "contains", value: "ILIKE" },
  { label: "is null", value: "IS NULL" },
];

const row: [string, string | null][] = [
  ["id", "7f3c2a10-4b1e-4c55-9d2a-0e7b6f1c9a42"],
  ["customer_id", "c41d9e0b-1a2f-4f7e-8b3c-5d6e7f8a9b0c"],
  ["status", "failed"],
  ["total", "129.90"],
  ["paid", "false"],
  ["notes", null],
  ["created_at", "2026-12-15 18:42:07+01"],
];

export function OverlaysSection(): React.JSX.Element {
  return (
    <GallerySection
      id="overlays"
      title="Overlays"
      description="Dialogs for focused tasks, sheets for details next to the data, menus for actions."
    >
      <GalleryExample
        title="Command Palette"
        description="Press Cmd+K (Ctrl+K) anywhere on this page."
      >
        <CommandPaletteDemo />
      </GalleryExample>
      <div className="grid gap-6 md:grid-cols-2">
        <GalleryExample title="Dialogs">
          <div className="flex flex-wrap gap-2">
            <Dialog>
              <DialogTrigger render={<Button />}>
                <PlusIcon data-icon="inline-start" />
                New Connection
              </DialogTrigger>
              <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                  <DialogTitle>New Connection</DialogTitle>
                  <DialogDescription>
                    Passwords go to the system keychain, never to disk.
                  </DialogDescription>
                </DialogHeader>
                <ConnectionForm />
              </DialogContent>
            </Dialog>
            <DropTableDialog />
          </div>
        </GalleryExample>
        <GalleryExample title="Sheet" description="Row details beside the grid.">
          <Sheet>
            <SheetTrigger render={<Button variant="outline" />}>
              <PanelRightIcon data-icon="inline-start" />
              Open Row
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>orders</SheetTitle>
                <SheetDescription className="font-mono text-xs">id = 7f3c2a10</SheetDescription>
              </SheetHeader>
              <dl className="flex flex-col divide-y px-4 text-sm">
                {row.map(([name, value]) => (
                  <div key={name} className="flex flex-col gap-1 py-2.5">
                    <dt className="text-xs text-muted-foreground">{name}</dt>
                    <dd className="font-mono text-[13px] break-all">
                      {value ?? <span className="text-muted-foreground italic">NULL</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </SheetContent>
          </Sheet>
        </GalleryExample>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        <GalleryExample title="Popover" description="A column filter.">
          <Popover>
            <PopoverTrigger render={<Button variant="outline" size="sm" />}>
              <FilterIcon data-icon="inline-start" />
              status
            </PopoverTrigger>
            <PopoverContent align="start">
              <PopoverHeader>
                <PopoverTitle>Filter status</PopoverTitle>
                <PopoverDescription>Rows are filtered in the database.</PopoverDescription>
              </PopoverHeader>
              <FieldGroup className="gap-3">
                <Select items={operators} defaultValue="=">
                  <SelectTrigger size="sm" className="w-full" aria-label="Operator">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {operators.map((operator) => (
                        <SelectItem key={operator.value} value={operator.value}>
                          {operator.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <Field>
                  <FieldLabel htmlFor="filter-value" className="sr-only">
                    Value
                  </FieldLabel>
                  <Input
                    id="filter-value"
                    className="font-mono text-[13px]"
                    defaultValue="failed"
                  />
                </Field>
                <Button size="sm">Apply</Button>
              </FieldGroup>
            </PopoverContent>
          </Popover>
        </GalleryExample>
        <GalleryExample title="Hover Card" description="Preview a foreign key target.">
          <p className="font-mono text-[13px]">
            customer_id ={" "}
            <HoverCard>
              <HoverCardTrigger
                render={
                  <a href="#overlays" className="text-primary underline-offset-4 hover:underline" />
                }
              >
                c41d9e0b
              </HoverCardTrigger>
              <HoverCardContent className="w-72">
                <div className="flex flex-col gap-2">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <TableIcon className="size-4 text-muted-foreground" />
                    customers
                  </span>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-xs">
                    <dt className="text-muted-foreground">name</dt>
                    <dd>Ada Novak</dd>
                    <dt className="text-muted-foreground">email</dt>
                    <dd className="truncate">ada.novak@example.com</dd>
                    <dt className="text-muted-foreground">country</dt>
                    <dd>SI</dd>
                  </dl>
                </div>
              </HoverCardContent>
            </HoverCard>
          </p>
        </GalleryExample>
        <GalleryExample title="Dropdown Menu" description="Actions for a table.">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
              <MoreHorizontalIcon data-icon="inline-start" />
              orders
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>public.orders</DropdownMenuLabel>
                <DropdownMenuItem>
                  <EyeIcon />
                  View Data
                </DropdownMenuItem>
                <DropdownMenuItem>
                  <FileCodeIcon />
                  Query in New Tab
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <DownloadIcon />
                    Export As
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuGroup>
                      <DropdownMenuItem>CSV</DropdownMenuItem>
                      <DropdownMenuItem>JSON</DropdownMenuItem>
                      <DropdownMenuItem>SQL INSERT</DropdownMenuItem>
                    </DropdownMenuGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuCheckboxItem defaultChecked>Show Row Numbers</DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem>Wrap Long Values</DropdownMenuCheckboxItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem variant="destructive">
                  <Trash2Icon />
                  Truncate
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </GalleryExample>
      </div>
      <GalleryExample title="Context Menu" description="Right-click the area below.">
        <ContextMenu>
          <ContextMenuTrigger className="flex h-28 items-center justify-center rounded-lg border border-dashed font-mono text-sm text-muted-foreground">
            public.orders
          </ContextMenuTrigger>
          <ContextMenuContent className="w-60">
            <ContextMenuGroup>
              <ContextMenuItem>
                <EyeIcon />
                Open
                <ContextMenuShortcut>
                  <Shortcut keys={["enter"]} />
                </ContextMenuShortcut>
              </ContextMenuItem>
              <ContextMenuItem>
                <CopyIcon />
                Copy Name
                <ContextMenuShortcut>
                  <Shortcut keys={["mod", "c"]} />
                </ContextMenuShortcut>
              </ContextMenuItem>
              <ContextMenuItem>
                <PencilIcon />
                Rename
              </ContextMenuItem>
            </ContextMenuGroup>
            <ContextMenuSeparator />
            <ContextMenuGroup>
              <ContextMenuItem variant="destructive">
                <Trash2Icon />
                Drop Table
              </ContextMenuItem>
            </ContextMenuGroup>
          </ContextMenuContent>
        </ContextMenu>
      </GalleryExample>
    </GallerySection>
  );
}
