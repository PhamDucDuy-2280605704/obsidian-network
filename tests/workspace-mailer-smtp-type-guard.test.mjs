import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("SMTP accepted-recipient parsing safely handles Nodemailer response types", async () => {
  const mailer = await read("src/lib/workspaces/mailer.ts");

  assert.match(mailer, /function acceptedRecipientAddress\(recipient: unknown\): string \| null/);
  assert.match(mailer, /if \(typeof recipient === "string"\) return recipient/);
  assert.match(mailer, /recipient === null \|\| typeof recipient !== "object" \|\| !\("address" in recipient\)/);
  assert.match(mailer, /const address = recipient\.address;\s*return typeof address === "string" \? address : null;/);
  assert.match(mailer, /const acceptedRecipients: unknown\[\] = result\.accepted \?\? \[\];/);
  assert.match(mailer, /acceptedRecipients\.some\(\(recipient\) => \{[\s\S]*?acceptedRecipientAddress\(recipient\)/);
  assert.doesNotMatch(mailer, /typeof recipient === "string" \? recipient : recipient\.address/);
});
