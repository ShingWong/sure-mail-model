// Differential parser parity (OPEN-MAIL-010).
//
// Parse every fixture twice:
//   1. sure-mime (Rust) → raw events → adaptRawMessage;
//   2. sure-mail's AssemblyScript parser → probeMime.
//
// Both are reduced to the canonical subset in expected.json and compared field
// by field. Missing checkouts are a stated skip (exit 2), never a green run.
//
//   SURE_WASM_CORE_DIR=<path> SURE_MAIL_DIR=<path> \
//     node --experimental-strip-types scripts/parity.mjs

import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { adaptRawMessage } from "../ts/src/adapter.ts";
import { normalizeMessageId } from "../ts/src/identity.ts";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, "..");
const FIXTURES = join(ROOT, "fixtures", "parity");
const WRITE_EXPECTED = process.argv.includes("--write-expected");
const SURE_WASM_CORE = resolve(process.env.SURE_WASM_CORE_DIR ?? join(ROOT, "..", "sure-wasm-core"));
const SURE_MAIL = resolve(process.env.SURE_MAIL_DIR ?? join(ROOT, "..", "sure-mail"));

function missing(what, path) {
  console.error(`parity: ${what} not found at ${path}`);
  console.error("parity: set SURE_WASM_CORE_DIR / SURE_MAIL_DIR, or run this gate where both checkouts exist");
  process.exit(2);
}

const sureMimeCrate = join(SURE_WASM_CORE, "crates", "sure-mime");
if (!existsSync(join(sureMimeCrate, "Cargo.toml"))) missing("sure-wasm-core crate", sureMimeCrate);

const probesPath = join(SURE_MAIL, "packages", "core", "dist", "probes.js");
if (!existsSync(probesPath)) {
  missing("sure-mail compiled probes", probesPath);
  console.error("parity: build it with `npm run build --workspace @shing.wong/sure-mail-core`");
}

const cargo =
  process.env.CARGO ??
  (existsSync(join(homedir(), ".cargo", "bin", "cargo"))
    ? join(homedir(), ".cargo", "bin", "cargo")
    : "cargo");

const { loadProbes } = await import(
  pathToFileURL(join(SURE_MAIL, "packages", "core", "test", "helpers", "load.mjs")).href
);
const probes = await loadProbes();

const work = mkdtempSync(join(tmpdir(), "sure-mail-model-parity-"));
try {
  mkdirSync(join(work, "src"), { recursive: true });
  cpSync(join(here, "parity", "main.rs"), join(work, "src", "main.rs"));
  const cargoToml = readFileSync(join(here, "parity", "Cargo.toml.tmpl"), "utf8").replace(
    "{{SURE_MIME_PATH}}",
    sureMimeCrate.replaceAll("\\", "/"),
  );
  writeFileSync(join(work, "Cargo.toml"), cargoToml);

  const names = readdirSync(FIXTURES)
    .filter((file) => file.endsWith(".eml"))
    .sort();

  if (names.length === 0) {
    console.error("parity: no fixtures found");
    process.exit(1);
  }

  let failed = 0;
  const results = [];

  for (const name of names) {
    const fixture = join(FIXTURES, name);
    const rust = JSON.parse(
      execFileSync(cargo, ["run", "--quiet", "--", fixture], {
        cwd: work,
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
        stdio: ["ignore", "pipe", "inherit"],
      }),
    );

    const record = adaptRawMessage(rust, {
      accountId: "parity",
      createdAt: 0,
    });
    const model = normalizeModel(record);

    const raw = readFileSync(fixture, "latin1");
    const as = JSON.parse(probes.probeMime(raw));
    const asView = normalizeAs(as);

    const differences = compare("", model, asView);
    results.push({ name, differences, asView });
    if (differences.length > 0) {
      failed += 1;
      console.error(`FAIL ${name}`);
      for (const difference of differences) console.error(`  ${difference}`);
    } else {
      console.log(`ok   ${name}`);
    }
  }

  // expected.json is a corpus guard: a fixture edit that changes the product
  // parser's answer must be deliberate, even when both live parsers still agree.
  const expectedPath = join(FIXTURES, "expected.json");
  if (WRITE_EXPECTED) {
    const expected = Object.fromEntries(results.map((result) => [result.name, result.asView]));
    writeFileSync(expectedPath, JSON.stringify(expected, null, 2) + "\n");
    console.log(`parity: wrote ${expectedPath}`);
  } else if (existsSync(expectedPath)) {
    const expected = JSON.parse(readFileSync(expectedPath, "utf8"));
    for (const result of results) {
      const want = expected[result.name];
      if (!want) {
        failed += 1;
        console.error(`FAIL ${result.name}: no expected.json entry`);
        continue;
      }
      const drift = compare("expected", want, result.asView);
      if (drift.length > 0) {
        failed += 1;
        console.error(`FAIL ${result.name}: fixture expectation drifted`);
        for (const difference of drift) console.error(`  ${difference}`);
      }
    }
  }

  console.log("");
  if (failed > 0) {
    console.error(`parity: ${failed}/${names.length} fixtures disagree`);
    process.exit(1);
  }
  console.log(`parity: ${names.length}/${names.length} fixtures agree`);
} finally {
  rmSync(work, { recursive: true, force: true });
}

function normalizeModel(record) {
  return {
    subject: record.subject,
    from: record.from ? [record.from] : [],
    to: record.to,
    cc: record.cc,
    bodyText: record.text ?? "",
    bodyHtml: record.html ?? "",
    attachments: (record.attachments ?? []).map((attachment) => ({
      filename: attachment.filename,
      contentType: attachment.contentType,
      size: attachment.size,
    })),
    messageId: record.messageId ?? "",
    threadRoot: record.threadId.startsWith("parity:") ? record.threadId.slice("parity:".length) : record.threadId,
  };
}

function normalizeAs(as) {
  return {
    subject: as.subject ?? "",
    from: as.from ?? [],
    to: as.to ?? [],
    cc: as.cc ?? [],
    bodyText: as.bodyText ?? "",
    bodyHtml: as.bodyHtml ?? "",
    attachments: (as.attachments ?? []).map((attachment) => ({
      filename: attachment.filename ?? "",
      contentType: attachment.contentType ?? "",
      size: attachment.size ?? 0,
    })),
    messageId: normalizeMessageId(as.headers?.messageId ?? "") ?? "",
    threadRoot: as.threadKey ?? "",
  };
}

function compare(path, left, right) {
  if (Object.is(left, right)) return [];
  if (typeof left !== typeof right) {
    return [`${path || "/"}: type ${typeof left} != ${typeof right}`];
  }
  if (left === null || right === null || typeof left !== "object") {
    return [`${path || "/"}: ${JSON.stringify(left)} != ${JSON.stringify(right)}`];
  }
  if (Array.isArray(left) !== Array.isArray(right)) {
    return [`${path || "/"}: array shape differs`];
  }
  const differences = [];
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of [...keys].sort()) {
    differences.push(...compare(`${path}/${key}`, left[key], right[key]));
  }
  return differences;
}
