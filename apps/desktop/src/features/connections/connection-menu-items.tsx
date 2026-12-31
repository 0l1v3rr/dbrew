import {
  CopyIcon,
  CopyPlusIcon,
  DatabasePlusIcon,
  FileCodeIcon,
  FolderInputIcon,
  FolderMinusIcon,
  KeyRoundIcon,
  NetworkIcon,
  PencilIcon,
  PlugIcon,
  RefreshCwIcon,
  Trash2Icon,
  UnplugIcon,
  UsersIcon,
  WorkflowIcon,
} from "lucide-react";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@/components/ui/context-menu.tsx";
import { ProjectIcon } from "@/features/connections/project-icon.tsx";
import { type ConnectionStatus, type Project, UNGROUPED } from "@/features/connections/types.ts";
import { copyText } from "@/lib/copy-text.ts";

export type ConnectionMenuItemsProps = {
  status: ConnectionStatus;
  host: string;
  groupId: string;
  otherProjects: Project[];
  /** Left out where the engine has no tables. */
  sql?: {
    onNewQuery: () => void;
    onViewDiagram: () => void;
    onViewStructure: () => void;
  };
  /** Left out where the engine has no keys. */
  onViewKeys?: () => void;
  /** Left out where the engine has no users. */
  onViewUsers?: () => void;
  /** Left out where the engine cannot create one. */
  onCreateDatabase?: () => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onRefresh: () => void;
  onMove: (groupId: string) => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

export function ConnectionMenuItems({
  status,
  host,
  groupId,
  otherProjects,
  sql,
  onViewKeys,
  onViewUsers,
  onCreateDatabase,
  onConnect,
  onDisconnect,
  onRefresh,
  onMove,
  onEdit,
  onDuplicate,
  onDelete,
}: ConnectionMenuItemsProps): React.JSX.Element {
  return (
    <>
      <ContextMenuGroup>
        {sql && (
          <>
            <ContextMenuItem
              onClick={() => {
                sql.onNewQuery();
              }}
            >
              <FileCodeIcon />
              New Query
            </ContextMenuItem>
            <ContextMenuItem onClick={sql.onViewDiagram}>
              <WorkflowIcon />
              View Diagram
            </ContextMenuItem>
            <ContextMenuItem onClick={sql.onViewStructure}>
              <NetworkIcon />
              Structure
            </ContextMenuItem>
          </>
        )}
        {onViewKeys && (
          <ContextMenuItem onClick={onViewKeys}>
            <KeyRoundIcon />
            Keys
          </ContextMenuItem>
        )}
        {onViewUsers && (
          <ContextMenuItem onClick={onViewUsers}>
            <UsersIcon />
            Users
          </ContextMenuItem>
        )}
        {onCreateDatabase && (
          <ContextMenuItem disabled={status !== "connected"} onClick={onCreateDatabase}>
            <DatabasePlusIcon />
            Create Database
          </ContextMenuItem>
        )}
        {status === "connected" ? (
          <>
            <ContextMenuItem onClick={onRefresh}>
              <RefreshCwIcon />
              Refresh
            </ContextMenuItem>
            <ContextMenuItem onClick={onDisconnect}>
              <UnplugIcon />
              Disconnect
            </ContextMenuItem>
          </>
        ) : (
          <ContextMenuItem disabled={status === "connecting"} onClick={onConnect}>
            <PlugIcon />
            Connect
          </ContextMenuItem>
        )}
      </ContextMenuGroup>
      <ContextMenuSeparator />
      <ContextMenuGroup>
        <ContextMenuItem onClick={onEdit}>
          <PencilIcon />
          Edit Connection
        </ContextMenuItem>
        <ContextMenuItem onClick={onDuplicate}>
          <CopyPlusIcon />
          Duplicate
        </ContextMenuItem>
        <ContextMenuItem
          onClick={() => {
            void copyText(host);
          }}
        >
          <CopyIcon />
          Copy Host
        </ContextMenuItem>
      </ContextMenuGroup>
      {(otherProjects.length > 0 || groupId !== UNGROUPED) && (
        <>
          <ContextMenuSeparator />
          <ContextMenuGroup>
            {otherProjects.length > 0 && (
              <ContextMenuSub>
                <ContextMenuSubTrigger className="gap-2">
                  <FolderInputIcon />
                  Move to Project
                </ContextMenuSubTrigger>
                <ContextMenuSubContent className="min-w-40">
                  <ContextMenuGroup>
                    {otherProjects.map((project) => (
                      <ContextMenuItem
                        key={project.id}
                        onClick={() => {
                          onMove(project.id);
                        }}
                      >
                        <ProjectIcon project={project} />
                        <span className="truncate">{project.name}</span>
                      </ContextMenuItem>
                    ))}
                  </ContextMenuGroup>
                </ContextMenuSubContent>
              </ContextMenuSub>
            )}
            {groupId !== UNGROUPED && (
              <ContextMenuItem
                onClick={() => {
                  onMove(UNGROUPED);
                }}
              >
                <FolderMinusIcon />
                Remove from Project
              </ContextMenuItem>
            )}
          </ContextMenuGroup>
        </>
      )}
      <ContextMenuSeparator />
      <ContextMenuGroup>
        <ContextMenuItem variant="destructive" onClick={onDelete}>
          <Trash2Icon />
          Delete Connection
        </ContextMenuItem>
      </ContextMenuGroup>
    </>
  );
}
