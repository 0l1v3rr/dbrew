import {
  ArrowLeftIcon,
  PencilIcon,
  PlusIcon,
  RotateCwIcon,
  SearchXIcon,
  Trash2Icon,
  UserIcon,
  UsersIcon,
} from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import type { StructureChange } from "@/bindings.gen.ts";
import { ProductionBadge } from "@/components/production-badge.tsx";
import { SearchInput } from "@/components/search-input.tsx";
import { StatusBar } from "@/components/status-bar.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { type Connection, connectionName } from "@/features/connections/types.ts";
import { runQuery } from "@/features/query/api.ts";
import { SectionEmpty } from "@/features/structure/section-empty.tsx";
import { StructureChangeDialog } from "@/features/structure/structure-change-dialog.tsx";
import { describeForm } from "@/features/structure/structure-form-model.ts";
import { type ChangeRequest, describeChange } from "@/features/structure/structure-model.ts";
import { TableError } from "@/features/table/table-error.tsx";
import { noEdits, plural, userLabel } from "@/features/users/access-model.ts";
import { type DatabaseUser, loadUsers, runAccessChange } from "@/features/users/api.ts";
import { rolesKey, useEdits } from "@/features/users/use-edits.ts";
import { useLoaded } from "@/features/users/use-loaded.ts";
import { UserForm } from "@/features/users/user-form.tsx";
import { UserList } from "@/features/users/user-list.tsx";
import { UserPage } from "@/features/users/user-page.tsx";
import { errorMessage } from "@/lib/error-message.ts";

export type ConnectedUsersProps = {
  connection: Connection;
  /** The user that is open; null shows the list. */
  userId: string | null;
  onNavigate: (userId: string | null) => void;
  onPendingCountChange: (count: number) => void;
};

const noUsers: readonly DatabaseUser[] = [];

export function ConnectedUsers({
  connection,
  userId,
  onNavigate,
  onPendingCountChange,
}: ConnectedUsersProps): React.JSX.Element {
  const [reloads, setReloads] = useState(0);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<{ user?: DatabaseUser } | null>(null);
  const [request, setRequest] = useState<ChangeRequest | null>(null);
  const [running, setRunning] = useState(false);
  const edits = useEdits();
  const { data, error, loading } = useLoaded(connection.id, reloads, () =>
    loadUsers(connection.id),
  );
  const reportPendingCount = useEffectEvent(onPendingCountChange);

  useEffect(() => {
    reportPendingCount(edits.count);
  }, [edits.count]);
  useEffect(
    () => () => {
      reportPendingCount(0);
    },
    [],
  );

  const users = data?.users ?? noUsers;
  const names = useMemo(() => new Map(users.map((user) => [user.id, user.name])), [users]);
  const opened = users.find((user) => user.id === userId);
  const own = users.filter((user) => !user.system);
  const needle = search.trim().toLowerCase();
  const listed = own.filter((user) => userLabel(user).toLowerCase().includes(needle));
  const schemas = connection.schema.filter((node) => node.kind === "schema");
  const production = connection.environment === "production";
  const roles = own.filter((user) => user.role).length;
  const Icon = opened?.role ? UsersIcon : UserIcon;

  const reload = (): void => {
    setReloads((count) => count + 1);
  };

  const leave = (id: string): void => {
    edits.forget(id);
    onNavigate(null);
  };

  const run = async (change: StructureChange, sql: string): Promise<void> => {
    await runAccessChange(connection.id, change, sql);
    toast.add({ title: describeForm(change), type: "success" });
    const access = change.kind === "access" ? change.change : null;
    if (access?.kind === "setRoles") {
      edits.change(rolesKey(access.user), () => noEdits);
    }
    if (access?.kind === "editUser") {
      const user = users.find((entry) => entry.id === access.user);
      // Another name or host makes another id, which only the driver knows.
      if (user && (access.to.name !== user.name || access.to.host !== user.host)) {
        leave(user.id);
      }
    }
    reload();
  };

  const drop = (dropped: ChangeRequest, sql: string): void => {
    setRequest(null);
    setRunning(true);
    runQuery(connection.id, crypto.randomUUID(), sql)
      .then(
        () => {
          toast.add({ title: describeChange(dropped).done, type: "success" });
          if (dropped.kind === "dropUser") {
            leave(dropped.user.id);
          }
          reload();
        },
        (failure: unknown) => {
          toast.add({
            title: "Could not run the change",
            description: errorMessage(failure),
            type: "error",
          });
        },
      )
      .finally(() => {
        setRunning(false);
      });
  };

  return (
    <div className="flex h-full flex-col">
      <div className="@container flex h-9 shrink-0 items-center gap-1 border-b px-1.5">
        {userId === null ? (
          <span className="flex items-center gap-1.5 px-1.5 text-[13px] font-medium">
            <UsersIcon aria-hidden className="size-4 text-muted-foreground" />
            Users
          </span>
        ) : (
          <>
            <Button
              size="xs"
              variant="ghost"
              className="text-muted-foreground"
              onClick={() => {
                onNavigate(null);
              }}
            >
              <ArrowLeftIcon data-icon="inline-start" />
              Users
            </Button>
            <span className="text-muted-foreground">/</span>
            {opened && (
              <span className="flex min-w-0 items-center gap-1.5 px-1 text-[13px] font-medium">
                <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{userLabel(opened)}</span>
              </span>
            )}
          </>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {opened ? (
            <>
              <TooltipIconButton
                label={`Edit ${opened.name}`}
                size="xs"
                disabled={!opened.canEdit}
                onClick={() => {
                  setForm({ user: opened });
                }}
              >
                <PencilIcon data-icon="inline-start" />
                <span className="@max-2xl:hidden">Edit</span>
              </TooltipIconButton>
              <TooltipIconButton
                label={`Drop ${opened.name}`}
                size="xs"
                className="hover:text-destructive"
                disabled={!opened.canDrop || running}
                onClick={() => {
                  setRequest({ kind: "dropUser", user: opened });
                }}
              >
                <Trash2Icon data-icon="inline-start" />
                <span className="@max-2xl:hidden">Drop</span>
              </TooltipIconButton>
            </>
          ) : (
            <>
              <SearchInput
                value={search}
                onValueChange={setSearch}
                placeholder="Search"
                label="Search users"
                className="h-7 w-48 @max-2xl:w-28"
              />
              <TooltipIconButton
                label="New User"
                size="xs"
                variant="outline"
                disabled={!data?.canCreate}
                onClick={() => {
                  setForm({});
                }}
              >
                <PlusIcon data-icon="inline-start" />
                <span className="@max-2xl:hidden">New User</span>
              </TooltipIconButton>
            </>
          )}
          <Separator
            orientation="vertical"
            className="mx-1 data-vertical:h-4 data-vertical:self-center"
          />
          <TooltipIconButton
            label="Reload"
            size="icon-xs"
            disabled={loading || running}
            onClick={reload}
          >
            {loading || running ? <Spinner /> : <RotateCwIcon />}
          </TooltipIconButton>
        </div>
      </div>
      {error !== null && <TableError title="Could Not Load the Users" message={error} />}
      {data === null ? (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          {loading && <Spinner aria-label="Loading users" />}
        </div>
      ) : opened ? (
        <UserPage
          key={opened.id}
          connectionId={connection.id}
          production={production}
          user={opened}
          users={users}
          schemas={schemas}
          reloads={reloads}
          edits={edits}
          onRun={run}
        />
      ) : userId !== null ? (
        <SectionEmpty
          icon={<UserIcon />}
          title="No Such User"
          description="It was dropped or renamed."
        />
      ) : listed.length === 0 ? (
        <SectionEmpty
          icon={<SearchXIcon />}
          title="No Matches"
          description="No user matches the search."
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setSearch("");
              }}
            >
              Clear Search
            </Button>
          }
        />
      ) : (
        <UserList
          users={listed}
          names={names}
          onOpen={(user) => {
            onNavigate(user.id);
          }}
          onEdit={(user) => {
            setForm({ user });
          }}
          onDrop={(user) => {
            setRequest({ kind: "dropUser", user });
          }}
        />
      )}
      <StatusBar>
        {production && <ProductionBadge />}
        <span className="ml-auto flex shrink-0 items-center gap-4">
          <span>{plural(own.length - roles, "user", "users")}</span>
          <span>{plural(roles, "role", "roles")}</span>
        </span>
      </StatusBar>
      <StructureChangeDialog
        connectionId={connection.id}
        connectionName={connectionName(connection)}
        production={production}
        request={request}
        support={{ cascade: data?.support.release ?? false, restartIdentity: false }}
        onConfirm={drop}
        onClose={() => {
          setRequest(null);
        }}
      />
      {form && data && (
        <UserForm
          connectionId={connection.id}
          production={production}
          user={form.user}
          support={data.support}
          onRun={run}
          onClose={() => {
            setForm(null);
          }}
        />
      )}
    </div>
  );
}
