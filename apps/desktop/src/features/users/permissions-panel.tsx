import { SearchXIcon } from "lucide-react";
import { useState } from "react";
import type { StructureChange } from "@/bindings.gen.ts";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { SectionEmpty } from "@/features/structure/section-empty.tsx";
import { describeForm } from "@/features/structure/structure-form-model.ts";
import { TableError } from "@/features/table/table-error.tsx";
import { countEdits, type Edits, isTableRow, noEdits } from "@/features/users/access-model.ts";
import { type AccessGrid, runAccessChange } from "@/features/users/api.ts";
import { GrantsDialog } from "@/features/users/grants-dialog.tsx";
import { PendingBar } from "@/features/users/pending-bar.tsx";
import { PermissionGrid } from "@/features/users/permission-grid.tsx";
import type { RowSubject } from "@/features/users/permission-row.tsx";
import { useLoaded } from "@/features/users/use-loaded.ts";

export type PermissionsPanelProps = {
  connectionId: string;
  production: boolean;
  /** Names what `load` loads: another one starts anew. */
  subject: string;
  rows: RowSubject;
  /** Loads again when it goes up. */
  reloads: number;
  load: () => Promise<AccessGrid>;
  search: string;
  onSearchClear: () => void;
  edits: Edits;
  onEditsChange: (update: (edits: Edits) => Edits) => void;
};

/** The permissions of a table or a user, to tick, review and run. */
export function PermissionsPanel({
  connectionId,
  production,
  subject,
  rows,
  reloads,
  load,
  search,
  onSearchClear,
  edits,
  onEditsChange,
}: PermissionsPanelProps): React.JSX.Element {
  const [runs, setRuns] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  const { data: grid, error, loading } = useLoaded(subject, reloads + runs, load);

  const run = async (change: StructureChange, sql: string): Promise<void> => {
    await runAccessChange(connectionId, change, sql);
    toast.add({ title: describeForm(change), type: "success" });
    onEditsChange(() => noEdits);
    setRuns((count) => count + 1);
  };

  if (grid === null) {
    return (
      <>
        {error !== null && <TableError title="Could Not Load the Permissions" message={error} />}
        <div className="flex min-h-0 flex-1 items-center justify-center">
          {loading && <Spinner aria-label="Loading permissions" />}
        </div>
      </>
    );
  }

  const needle = search.trim().toLowerCase();
  const searched = rows === "places" ? grid.rows.filter(isTableRow) : grid.rows;
  const nothing = needle !== "" && !searched.some((row) => row.name.toLowerCase().includes(needle));

  return (
    <>
      {nothing ? (
        <SectionEmpty
          icon={<SearchXIcon />}
          title="No Matches"
          description="Nothing here matches the search."
          action={
            <Button size="sm" variant="outline" onClick={onSearchClear}>
              Clear Search
            </Button>
          }
        />
      ) : (
        <PermissionGrid
          grid={grid}
          subject={rows}
          search={search}
          edits={edits}
          onEditsChange={onEditsChange}
        />
      )}
      <PendingBar
        hint="A dimmed tick comes from a role, a wider grant or being the owner: point at it to see which."
        count={countEdits(edits)}
        onReview={() => {
          setReviewing(true);
        }}
        onCancel={() => {
          onEditsChange(() => noEdits);
        }}
      />
      {reviewing && (
        <GrantsDialog
          connectionId={connectionId}
          production={production}
          grid={grid}
          edits={edits}
          onRun={run}
          onClose={() => {
            setReviewing(false);
          }}
        />
      )}
    </>
  );
}
