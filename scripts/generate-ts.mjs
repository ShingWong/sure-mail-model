// Generate TypeScript record types from schema/*.v1.json.
//
// JSON Schema is the source of truth. The generated file is checked in and
// `--check` fails when it drifts, so a schema change cannot silently leave the
// TS surface stale.
//
//   node --experimental-strip-types scripts/generate-ts.mjs
//   node --experimental-strip-types scripts/generate-ts.mjs --check

import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, "..");
const SCHEMA_DIR = join(ROOT, "schema");
const OUT = join(ROOT, "ts", "src", "generated.ts");
const CHECK = process.argv.includes("--check");

const files = readdirSync(SCHEMA_DIR)
  .filter((file) => file.endsWith(".v1.json"))
  .sort();

const documents = files.map((file) => {
  const document = JSON.parse(readFileSync(join(SCHEMA_DIR, file), "utf8"));
  return { file, document };
});

/** Every way a `$ref` may name a schema: file, basename or absolute `$id`. */
const typeNames = new Map();
for (const { file, document } of documents) {
  typeNames.set(file, document.title);
  typeNames.set(document.$id, document.title);
  typeNames.set(document.$id.split("/").pop(), document.title);
}

function referencedType(ref) {
  const direct = typeNames.get(ref) ?? typeNames.get(ref.split("/").pop());
  if (!direct) {
    throw new Error(`generate-ts: unresolved $ref "${ref}"`);
  }
  return direct;
}

function primitive(type, schema) {
  switch (type) {
    case "string":
      return "string";
    case "integer":
    case "number":
      return "number";
    case "boolean":
      return "boolean";
    case "null":
      return "null";
    case "array": {
      const item = typeOf(schema.items ?? {});
      return item.includes(" | ") ? `(${item})[]` : `${item}[]`;
    }
    case "object": {
      if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
        return `Record<string, ${typeOf(schema.additionalProperties)}>`;
      }
      return "Record<string, unknown>";
    }
    default:
      return "unknown";
  }
}

function typeOf(schema) {
  if (!schema || typeof schema !== "object") return "unknown";
  if (schema.$ref) return referencedType(schema.$ref);
  if (schema.oneOf) return schema.oneOf.map(typeOf).join(" | ");
  if (schema.enum) {
    return [...new Set(schema.enum.map((value) => (value === null ? "null" : JSON.stringify(value))))].join(
      " | ",
    );
  }
  if (Array.isArray(schema.type)) {
    return schema.type.map((type) => primitive(type, schema)).join(" | ");
  }
  return primitive(schema.type, schema);
}

function render(document) {
  if (document.type === "array" || document.enum) {
    return `export type ${document.title} = ${typeOf(document)}\n`;
  }

  const required = new Set(document.required ?? []);
  const lines = [`export interface ${document.title} {`];
  for (const [name, schema] of Object.entries(document.properties ?? {})) {
    const key = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name) ? name : JSON.stringify(name);
    const optional = required.has(name) ? "" : "?";
    lines.push(`  ${key}${optional}: ${typeOf(schema)}`);
  }
  lines.push("}");
  return lines.join("\n") + "\n";
}

const body = documents
  .map(({ document }) => render(document))
  .join("\n");

const file = `// GENERATED FILE — do not edit by hand.
//
// Source: schema/*.v1.json
// Regenerate: node --experimental-strip-types scripts/generate-ts.mjs
//
// JSON Schema is the source of truth. \`--check\` fails when this file drifts.

${body}`;

if (CHECK) {
  const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
  if (current !== file) {
    console.error("generate-ts: ts/src/generated.ts is stale — re-run without --check");
    process.exit(1);
  }
  console.log(`generate-ts: ${documents.length} schemas, generated file is current`);
  process.exit(0);
}

writeFileSync(OUT, file);
console.log(`generate-ts: wrote ${OUT} (${documents.length} schemas)`);
