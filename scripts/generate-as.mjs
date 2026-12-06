// Generate AssemblyScript-compatible constants for the mail model.
//
// The AS core cannot import TypeScript or JSON Schema at build time, so the
// vocabularies, field names, tables and indexes it needs are generated here and
// checked in. `--check` fails when the schemas or `STORAGE_SCHEMA` move.
//
//   node --experimental-strip-types scripts/generate-as.mjs
//   node --experimental-strip-types scripts/generate-as.mjs --check

import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { STORAGE_SCHEMA } from "../ts/src/schema-info.ts";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, "..");
const SCHEMA_DIR = join(ROOT, "schema");
const OUT = join(ROOT, "as", "model.ts");
const CHECK = process.argv.includes("--check");

const documents = new Map(
  readdirSync(SCHEMA_DIR)
    .filter((file) => file.endsWith(".v1.json"))
    .map((file) => [file, JSON.parse(readFileSync(join(SCHEMA_DIR, file), "utf8"))]),
);

const upperSnake = (value) =>
  value
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();

const lines = [];
lines.push("// GENERATED FILE — do not edit by hand.");
lines.push("//");
lines.push("// Source: schema/*.v1.json and ts/src/schema-info.ts");
lines.push("// Regenerate: node --experimental-strip-types scripts/generate-as.mjs");
lines.push("//");
lines.push("// AssemblyScript-compatible constants only: no nullable primitives, no");
lines.push("// runtime imports. Record field lists are functions so they allocate at call");
lines.push("// time rather than as mutable global arrays.");
lines.push("");
lines.push('export const MODEL_VERSION: string = "1";');
lines.push("");

function enumBlock(schemaFile, property, prefix) {
  const schema = documents.get(schemaFile);
  const values = schema?.properties?.[property]?.enum ?? [];
  for (const value of values) {
    if (value === null) continue;
    const name = `${prefix}_${upperSnake(value)}`;
    lines.push(`export const ${name}: string = ${JSON.stringify(value)};`);
  }
  lines.push("");
}

lines.push("// Identity kinds.");
enumBlock("message.v1.json", "identityKind", "IDENTITY_KIND");
lines.push("// Message location durability and source.");
enumBlock("message-location.v1.json", "durability", "DURABILITY");
enumBlock("message-location.v1.json", "source", "LOCATION_SOURCE");
lines.push("// Draft modes and lifecycle.");
enumBlock("draft.v1.json", "mode", "DRAFT_MODE");
enumBlock("draft.v1.json", "status", "DRAFT_STATUS");

const knownFlags = documents.get("flags.v1.json")?.known ?? [];
for (const flag of knownFlags) {
  lines.push(`export const FLAG_${upperSnake(flag)}: string = ${JSON.stringify(flag)};`);
}
lines.push("");
lines.push("export function knownFlags(): string[] {");
lines.push(`  return [${knownFlags.map((flag) => JSON.stringify(flag)).join(", ")}];`);
lines.push("}");
lines.push("");

function fieldsFunction(schemaFile, functionName) {
  const schema = documents.get(schemaFile);
  const fields = Object.keys(schema?.properties ?? {});
  lines.push(`export function ${functionName}(): string[] {`);
  lines.push(`  return [${fields.map((field) => JSON.stringify(field)).join(", ")}];`);
  lines.push("}");
}
fieldsFunction("address.v1.json", "addressFields");
fieldsFunction("attachment.v1.json", "attachmentFields");
fieldsFunction("message.v1.json", "messageRecordFields");
fieldsFunction("message-location.v1.json", "messageLocationRecordFields");
fieldsFunction("thread.v1.json", "threadRecordFields");
fieldsFunction("draft.v1.json", "draftRecordFields");
lines.push("");

const tables = STORAGE_SCHEMA.tables ?? [];
for (const table of tables) {
  lines.push(`export const TABLE_${upperSnake(table.tableName)}: string = ${JSON.stringify(table.tableName)};`);
}
lines.push("");
lines.push("export function tableNames(): string[] {");
lines.push(`  return [${tables.map((table) => JSON.stringify(table.tableName)).join(", ")}];`);
lines.push("}");
lines.push("");

const indexes = STORAGE_SCHEMA.indexes ?? [];
for (const index of indexes) {
  lines.push(`export const INDEX_${upperSnake(index.name)}: string = ${JSON.stringify(index.name)};`);
}
lines.push("");
lines.push("export function indexNames(): string[] {");
lines.push(`  return [${indexes.map((index) => JSON.stringify(index.name)).join(", ")}];`);
lines.push("}");
lines.push("");

const fts = indexes.find((index) => index.kind === "fts");
if (fts) {
  lines.push(`export const MESSAGES_FTS_TABLE: string = ${JSON.stringify(fts.name)};`);
  lines.push("export function messagesFtsColumns(): string[] {");
  lines.push(`  return [${fts.columns.map((column) => JSON.stringify(column)).join(", ")}];`);
  lines.push("}");
  lines.push("");
}

const file = lines.join("\n");
if (CHECK) {
  const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
  if (current !== file) {
    console.error("generate-as: as/model.ts is stale — re-run without --check");
    process.exit(1);
  }
  console.log("generate-as: as/model.ts is current");
  process.exit(0);
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, file);
console.log(`generate-as: wrote ${OUT}`);
