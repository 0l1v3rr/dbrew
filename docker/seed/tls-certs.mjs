import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("../data/tls/", import.meta.url));

function openssl(...args) {
  execFileSync("openssl", args, { cwd: dir, stdio: "pipe" });
}

mkdirSync(dir, { recursive: true });
if (!existsSync(`${dir}server.crt`)) {
  const newKey = ["-newkey", "rsa:2048", "-nodes"];
  const days = ["-days", "3650"];
  openssl(
    "req",
    "-x509",
    ...newKey,
    ...days,
    "-subj",
    "/CN=DBrew Test CA",
    "-keyout",
    "ca.key",
    "-out",
    "ca.crt",
  );
  openssl(
    "req",
    ...newKey,
    "-subj",
    "/CN=localhost",
    "-keyout",
    "server.key",
    "-out",
    "server.csr",
  );
  // The names the tests and the SSH bastion reach the server by.
  writeFileSync(
    `${dir}server.ext`,
    "subjectAltName=DNS:localhost,DNS:redis\nbasicConstraints=CA:FALSE\n",
  );
  openssl(
    "x509",
    "-req",
    "-in",
    "server.csr",
    "-CA",
    "ca.crt",
    "-CAkey",
    "ca.key",
    "-CAcreateserial",
    ...days,
    "-extfile",
    "server.ext",
    "-out",
    "server.crt",
  );
  // Redis reads it as a user of its own in the container.
  chmodSync(`${dir}server.key`, 0o644);
}

console.log(`TLS test certificates: ${dir}`);
