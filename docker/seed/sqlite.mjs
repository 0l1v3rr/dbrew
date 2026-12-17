import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const seedDir = fileURLToPath(new URL("sqlite/", import.meta.url));
const dataDir = fileURLToPath(new URL("../data/", import.meta.url));
const target = `${dataDir}shop.sqlite`;

rmSync(dataDir, { recursive: true, force: true });
mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(target);
db.exec("PRAGMA foreign_keys = ON");
for (const file of readdirSync(seedDir)
  .filter((name) => name.endsWith(".sql"))
  .sort()) {
  db.exec(readFileSync(`${seedDir}${file}`, "utf8"));
}
db.close();

console.log(`SQLite test database: ${target}`);
