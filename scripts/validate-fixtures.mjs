// Validate the synthetic fixture corpus against schema/*.v1.json.
//
// Schema is the source of truth; a fixture that does not satisfy it is a bug in
// the fixture or the schema, not a parser difference to investigate later.
//
//   node scripts/validate-fixtures.mjs

import Ajv2020 from "ajv/dist/2020.js";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, "..");
const SCHEMA_DIR = join(ROOT, "schema");
const FIXTURE_DIR = join(ROOT, "fixtures");

const ajv = new Ajv2020({ allErrors: true, strict: false });
const schemaFiles = readdirSync(SCHEMA_DIR)
  .filter((file) => file.endsWith(".v1.json"))
  .sort();

for (const file of schemaFiles) {
  const document = JSON.parse(readFileSync(join(SCHEMA_DIR, file), "utf8"));
  ajv.addSchema(document, file);
}

const fixtureTypes = {
  address: "address.v1.json",
  attachment: "attachment.v1.json",
  draft: "draft.v1.json",
  flags: "flags.v1.json",
  message: "message.v1.json",
  "message-location": "message-location.v1.json",
  thread: "thread.v1.json",
};

let checked = 0;
const problems = [];

for (const [directory, schemaFile] of Object.entries(fixtureTypes)) {
  const validate = ajv.getSchema(schemaFile);
  if (!validate) throw new Error(`validate-fixtures: no schema registered for ${schemaFile}`);
  const dir = join(FIXTURE_DIR, directory);
  let files;
  try {
    files = readdirSync(dir).filter((file) => file.endsWith(".json")).sort();
  } catch {
    continue;
  }
  for (const file of files) {
    const path = join(dir, file);
    const value = JSON.parse(readFileSync(path, "utf8"));
    checked += 1;
    if (!validate(value)) {
      const detail = (validate.errors ?? [])
        .map((error) => `${error.instancePath || "/"} ${error.message}`)
        .join("; ");
      problems.push(`${directory}/${file}: ${detail}`);
    }
  }
}

if (problems.length > 0) {
  console.error(`validate-fixtures: ${problems.length} invalid fixture(s):`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}

console.log(`validate-fixtures: ${checked} fixtures valid against ${schemaFiles.length} schemas`);
