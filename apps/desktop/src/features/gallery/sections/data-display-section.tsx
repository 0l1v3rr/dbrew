import { ClockIcon, FileCodeIcon } from "lucide-react";
import { CodeBlock } from "@/components/code-block.tsx";
import { ChangePreview } from "@/components/change-preview.tsx";
import { SqlCode } from "@/components/sql-code.tsx";
import { ForeignKeyIcon } from "@/components/foreign-key-icon.tsx";
import { PrimaryKeyIcon } from "@/components/primary-key-icon.tsx";
import { ConnectionSummary } from "@/components/connection-summary.tsx";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion.tsx";
import { Badge } from "@/components/ui/badge.tsx";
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
import { demoConnections, demoProjects } from "@/features/connections/demo-connections.ts";
import { ProjectIcon } from "@/features/connections/project-icon.tsx";
import { connectionName } from "@/features/connections/types.ts";
import { PermissionGridDemo } from "@/features/gallery/blocks/permission-grid-demo.tsx";
import { GalleryExample } from "@/features/gallery/gallery-example.tsx";
import { GallerySection } from "@/features/gallery/gallery-section.tsx";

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

const statuses = ["connected", "failed"] as const;

export function DataDisplaySection(): React.JSX.Element {
  return (
    <GallerySection
      id="data-display"
      title="Data Display"
      description="Connection summaries, tables for structure, items for lists. Data in mono, chrome in Inter."
    >
      <GalleryExample
        title="Connection Summary"
        description="Engine logo, name, environment and host, with a dot when connected or failed: sidebar rows, project settings and the main header."
      >
        <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          {demoConnections.map((connection, index) => (
            <li key={connection.id} className="flex">
              <ConnectionSummary
                engine={connection.engine}
                name={connectionName(connection)}
                host={connection.host}
                environment={connection.environment}
                status={statuses[index]}
              />
            </li>
          ))}
        </ul>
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
                      <PrimaryKeyIcon className="size-3.5" aria-label="Primary key" />
                    )}
                    {row.key === "fk" && (
                      <ForeignKeyIcon className="size-3.5" aria-label="Foreign key" />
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
      <GalleryExample
        title="Permission Grid"
        description="PermissionGrid with a PendingBar: a box for every permission. A changed one is tinted until it is reviewed, one that is inherited is dimmed and says where it comes from."
        className="p-0"
      >
        <PermissionGridDemo />
      </GalleryExample>
      <GalleryExample
        title="Code Block"
        description="Text to read or copy as it is: a fingerprint, a command, the SQL an AI client wants to run. Long lines wrap, long blocks scroll."
      >
        <div className="flex flex-col gap-3">
          <CodeBlock>SHA256:nThbg6kXUpJWGl7E1IGOCspRomTxdCARLviKw6E5SY8</CodeBlock>
          <CodeBlock className="max-h-24">
            <SqlCode>
              {
                "UPDATE products\nSET price = 12.5, updated_at = now()\nWHERE id = 1234\nRETURNING id, name, price"
              }
            </SqlCode>
          </CodeBlock>
        </div>
      </GalleryExample>
      <GalleryExample
        title="Change Preview"
        description="What a change will run, and why another one cannot."
      >
        <div className="flex w-full flex-col gap-3">
          <ChangePreview
            text={'HSET shop:customer:1 name "Ada Lovelace"\nEXPIRE shop:customer:1 3600'}
            error={null}
            language="redis"
            fallback={null}
          />
          <ChangePreview text={null} error="there already is a key shop:cart:1" fallback={null} />
        </div>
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
            title="Project Icons"
            description="Projects show their first letter until they have an icon."
          >
            <div className="flex items-center gap-4">
              {demoProjects.map((project) => (
                <span key={project.id} className="flex items-center gap-2 text-sm">
                  <ProjectIcon project={project} />
                  {project.name}
                </span>
              ))}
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
