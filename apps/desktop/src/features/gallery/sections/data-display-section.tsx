import {
  ClockIcon,
  CopyIcon,
  FileCodeIcon,
  KeyRoundIcon,
  LinkIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlugIcon,
  Trash2Icon,
} from "lucide-react";
import type { Engine } from "@/bindings.gen.ts";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { EnvironmentBadge, type EnvironmentKind } from "@/components/environment-badge.tsx";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion.tsx";
import { Avatar, AvatarFallback, AvatarGroup } from "@/components/ui/avatar.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card.tsx";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table.tsx";
import { GalleryExample } from "@/features/gallery/gallery-example.tsx";
import { GallerySection } from "@/features/gallery/gallery-section.tsx";

const connections: {
  name: string;
  engine: Engine;
  version: string;
  host: string;
  kind: EnvironmentKind;
  env: string;
  used: string;
}[] = [
  {
    name: "Shop",
    engine: "postgres",
    version: "PostgreSQL 17",
    host: "localhost:5432/shop",
    kind: "development",
    env: "dev",
    used: "2 minutes ago",
  },
  {
    name: "Shop Sessions",
    engine: "redis",
    version: "Redis 8",
    host: "test-cache.internal:6379/0",
    kind: "testing",
    env: "test",
    used: "Yesterday",
  },
  {
    name: "Shop",
    engine: "postgres",
    version: "PostgreSQL 17",
    host: "db.shop.internal:5432/shop",
    kind: "production",
    env: "prod",
    used: "3 days ago",
  },
];

const structure = [
  { column: "id", type: "uuid", nullable: false, fallback: "gen_random_uuid()", key: "pk" },
  { column: "customer_id", type: "uuid", nullable: false, fallback: null, key: "fk" },
  { column: "status", type: "order_status", nullable: false, fallback: "'pending'", key: null },
  { column: "total", type: "numeric(12,2)", nullable: false, fallback: "0", key: null },
  { column: "notes", type: "text", nullable: true, fallback: null, key: null },
  { column: "created_at", type: "timestamptz", nullable: false, fallback: "now()", key: null },
];

const history = [
  {
    sql: "SELECT * FROM orders WHERE status = 'failed' AND created_at > now() - interval '1 day'",
    when: "10:42",
    rows: "38 rows",
  },
  {
    sql: "UPDATE products SET active = false WHERE sku LIKE 'OLD-%'",
    when: "10:17",
    rows: "12 rows changed",
  },
  {
    sql: "SELECT country, sum(total) FROM orders JOIN customers ON customers.id = orders.customer_id GROUP BY 1",
    when: "09:58",
    rows: "24 rows",
  },
];

const projects = ["Shop", "Billing", "Analytics"];

export function DataDisplaySection(): React.JSX.Element {
  return (
    <GallerySection
      id="data-display"
      title="Data Display"
      description="Cards for connections, tables for structure, items for lists. Data in mono, chrome in Inter."
    >
      <GalleryExample
        title="Connection Cards"
        description="Right-click a card for the same actions as its menu."
      >
        <div className="grid gap-4 lg:grid-cols-3">
          {connections.map((connection) => (
            <ContextMenu key={connection.host}>
              <ContextMenuTrigger
                render={
                  <Card size="sm">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <EngineIcon engine={connection.engine} size="sm" />
                        {connection.name}
                        <EnvironmentBadge kind={connection.kind} label={connection.env} />
                      </CardTitle>
                      <CardDescription className="truncate font-mono text-xs">
                        {connection.host}
                      </CardDescription>
                      <CardAction>
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                aria-label="Connection Actions"
                              />
                            }
                          >
                            <MoreHorizontalIcon />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuGroup>
                              <DropdownMenuItem>
                                <PencilIcon />
                                Edit
                              </DropdownMenuItem>
                              <DropdownMenuItem>
                                <CopyIcon />
                                Duplicate
                              </DropdownMenuItem>
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuGroup>
                              <DropdownMenuItem variant="destructive">
                                <Trash2Icon />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuGroup>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </CardAction>
                    </CardHeader>
                    <CardContent className="text-xs text-muted-foreground">
                      {connection.version}, used {connection.used}
                    </CardContent>
                    <CardFooter>
                      <Button size="sm" variant="outline" className="w-full">
                        <PlugIcon data-icon="inline-start" />
                        Connect
                      </Button>
                    </CardFooter>
                  </Card>
                }
              />
              <ContextMenuContent className="min-w-48">
                <ContextMenuGroup>
                  <ContextMenuItem>
                    <PlugIcon />
                    Connect
                  </ContextMenuItem>
                  <ContextMenuItem>
                    <PencilIcon />
                    Edit
                  </ContextMenuItem>
                  <ContextMenuItem>
                    <CopyIcon />
                    Duplicate
                  </ContextMenuItem>
                </ContextMenuGroup>
                <ContextMenuSeparator />
                <ContextMenuGroup>
                  <ContextMenuItem variant="destructive">
                    <Trash2Icon />
                    Delete
                  </ContextMenuItem>
                </ContextMenuGroup>
              </ContextMenuContent>
            </ContextMenu>
          ))}
        </div>
      </GalleryExample>
      <GalleryExample
        title="Structure Table"
        description="Small, static tables use Table; result sets use the Data Grid."
        className="p-0"
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Column</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Nullable</TableHead>
              <TableHead className="pr-5">Default</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="font-mono text-[13px]">
            {structure.map((row) => (
              <TableRow key={row.column}>
                <TableCell className="pl-5">
                  <span className="flex items-center gap-2">
                    {row.key === "pk" && (
                      <KeyRoundIcon className="size-3.5 text-warning" aria-label="Primary key" />
                    )}
                    {row.key === "fk" && (
                      <LinkIcon className="size-3.5 text-primary" aria-label="Foreign key" />
                    )}
                    {row.column}
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground">{row.type}</TableCell>
                <TableCell>
                  {row.nullable ? "YES" : <span className="text-muted-foreground">NO</span>}
                </TableCell>
                <TableCell className="pr-5 text-muted-foreground">
                  {row.fallback ?? <span className="italic opacity-60">NULL</span>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </GalleryExample>
      <div className="grid gap-6 md:grid-cols-2">
        <GalleryExample title="Query History" description="Items in a scroll area." className="p-2">
          <ScrollArea className="h-64">
            <ItemGroup>
              {history.map((entry) => (
                <Item
                  key={entry.when}
                  size="sm"
                  render={<button type="button" className="w-full text-left" />}
                >
                  <ItemMedia variant="icon">
                    <FileCodeIcon />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle className="line-clamp-1 font-mono text-xs font-normal">
                      {entry.sql}
                    </ItemTitle>
                    <ItemDescription className="flex items-center gap-1.5 text-xs">
                      <ClockIcon className="size-3" />
                      {entry.when}, {entry.rows}
                    </ItemDescription>
                  </ItemContent>
                </Item>
              ))}
            </ItemGroup>
          </ScrollArea>
        </GalleryExample>
        <div className="flex flex-col gap-6">
          <GalleryExample
            title="Project Avatars"
            description="Projects get initials until they have an icon."
          >
            <div className="flex items-center gap-4">
              {projects.map((project) => (
                <Avatar key={project}>
                  <AvatarFallback>{project.slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
              ))}
              <AvatarGroup>
                {projects.map((project) => (
                  <Avatar key={project} size="sm">
                    <AvatarFallback>{project.slice(0, 1)}</AvatarFallback>
                  </Avatar>
                ))}
              </AvatarGroup>
            </div>
          </GalleryExample>
          <GalleryExample
            title="Accordion"
            description="Grouped details, for example indexes and constraints."
          >
            <Accordion defaultValue={["indexes"]}>
              <AccordionItem value="indexes">
                <AccordionTrigger>
                  <span className="flex items-center gap-2">
                    Indexes <Badge variant="secondary">3</Badge>
                  </span>
                </AccordionTrigger>
                <AccordionContent className="flex flex-col gap-1 font-mono text-xs text-muted-foreground">
                  <span>orders_pkey (id)</span>
                  <span>orders_customer_id_idx (customer_id)</span>
                  <span>orders_created_at_idx (created_at DESC)</span>
                </AccordionContent>
              </AccordionItem>
              <AccordionItem value="constraints">
                <AccordionTrigger>Constraints</AccordionTrigger>
                <AccordionContent className="font-mono text-xs text-muted-foreground">
                  orders_total_check CHECK (total &gt;= 0)
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </GalleryExample>
        </div>
      </div>
    </GallerySection>
  );
}
