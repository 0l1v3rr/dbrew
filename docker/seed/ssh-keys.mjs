import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("../data/ssh/", import.meta.url));
const keys = [
  { name: "id_ed25519", passphrase: "" },
  { name: "id_ed25519_passphrase", passphrase: "dbrew" },
];

mkdirSync(dir, { recursive: true });
for (const { name, passphrase } of keys) {
  if (!existsSync(`${dir}${name}`)) {
    execFileSync("ssh-keygen", [
      "-q",
      "-t",
      "ed25519",
      "-N",
      passphrase,
      "-C",
      "dbrew-test",
      "-f",
      `${dir}${name}`,
    ]);
  }
}
writeFileSync(
  `${dir}authorized_keys`,
  keys.map(({ name }) => readFileSync(`${dir}${name}.pub`, "utf8")).join(""),
);

console.log(`SSH test keys: ${dir}`);
