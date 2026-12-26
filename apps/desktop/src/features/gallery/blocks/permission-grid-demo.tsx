import { useState } from "react";
import { countEdits, noEdits } from "@/features/users/access-model.ts";
import { demoTableAccess } from "@/features/users/demo-users.ts";
import { PendingBar } from "@/features/users/pending-bar.tsx";
import { PermissionGrid } from "@/features/users/permission-grid.tsx";

const grid = demoTableAccess("public.orders");

export function PermissionGridDemo(): React.JSX.Element {
  const [edits, setEdits] = useState(noEdits);
  const cancel = (): void => {
    setEdits(noEdits);
  };

  return (
    <div className="flex h-56 flex-col">
      <PermissionGrid
        grid={grid}
        subject="users"
        search=""
        edits={edits}
        onEditsChange={setEdits}
      />
      <PendingBar
        hint="A dimmed tick is inherited: point at it to see from where."
        count={countEdits(edits)}
        onReview={cancel}
        onCancel={cancel}
      />
    </div>
  );
}
