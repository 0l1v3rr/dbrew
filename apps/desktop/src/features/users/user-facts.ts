import type { DatabaseUser } from "@/features/users/api.ts";

/** What a user may do on the whole server, in words. */
export function userRights(user: DatabaseUser): string[] {
  return [
    ...(user.superuser ? ["Superuser"] : []),
    ...(user.createDatabases ? ["Create Databases"] : []),
    ...(user.createUsers ? ["Manage Users"] : []),
  ];
}

export function userFacts(user: DatabaseUser): [label: string, value: string][] {
  const rights = userRights(user);
  return [
    ["Type", user.role ? "Role" : "User"],
    ...(user.host === null ? [] : [["From Host", user.host] satisfies [string, string]]),
    ["Can Log In", user.canLogIn ? "Yes" : "No"],
    ["Rights", rights.length === 0 ? "None" : rights.join(", ")],
    ["Connection Limit", user.connectionLimit?.toLocaleString("en-US") ?? "None"],
    ...(user.expires === null
      ? []
      : [["Password Expires", user.expires] satisfies [string, string]]),
    ...user.properties.map((property): [string, string] => [property.label, property.value]),
  ];
}
