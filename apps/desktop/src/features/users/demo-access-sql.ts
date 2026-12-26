import type { AccessChange } from "@/bindings.gen.ts";

type GrantTarget = Extract<AccessChange, { kind: "setGrants" }>["changes"][number]["target"];

function place(target: GrantTarget): string {
  switch (target.kind) {
    case "server":
      return "*.*";
    case "database":
      return "DATABASE shop";
    case "schema":
      return `SCHEMA ${target.schema}`;
    case "futureTables":
      return "TABLES";
    case "table":
      return target.table;
  }
}

/** Roughly the SQL of the PostgreSQL driver, so the browser build has something to show. */
export function demoAccessSql(change: AccessChange): string {
  switch (change.kind) {
    case "createUser":
      return `CREATE ROLE "${change.user.name}"${change.user.role ? "" : "\n  LOGIN\n  PASSWORD '********'"};`;
    case "editUser":
      return `ALTER ROLE ${change.user}${change.to.password ? "\n  PASSWORD '********'" : ""}\n  ${change.to.canLogIn ? "LOGIN" : "NOLOGIN"};`;
    case "dropUser":
      return `${change.release ? `REASSIGN OWNED BY ${change.user} TO CURRENT_USER;\nDROP OWNED BY ${change.user};\n` : ""}DROP ROLE ${change.user};`;
    case "setGrants":
      return change.changes
        .map(({ grant, privileges, target, user }) => {
          const prefix =
            target.kind === "futureTables"
              ? `ALTER DEFAULT PRIVILEGES IN SCHEMA ${target.schema} `
              : "";
          return `${prefix}${grant ? "GRANT" : "REVOKE"} ${privileges.join(", ")} ON ${place(target)} ${grant ? "TO" : "FROM"} ${user};`;
        })
        .join("\n");
    case "setRoles":
      return [
        ...change.revoke.map((role) => `REVOKE ${role} FROM ${change.user};`),
        ...change.grant.map((role) => `GRANT ${role} TO ${change.user};`),
      ].join("\n");
  }
}
