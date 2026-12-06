// The differential oracle is a separate gate because it needs two sibling
// checkouts and a Rust toolchain. `npm run parity` runs it interactively; this
// test documents and invokes it when explicitly enabled.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const enabled = process.env.SURE_MAIL_MODEL_PARITY === "1";

test(
  "differential parser parity over the shared corpus",
  {
    skip: enabled
      ? false
      : "set SURE_MAIL_MODEL_PARITY=1 with sibling sure-wasm-core and sure-mail checkouts",
    timeout: 600_000,
  },
  () => {
    const output = execFileSync(
      process.execPath,
      ["--experimental-strip-types", join(ROOT, "scripts", "parity.mjs")],
      {
        cwd: ROOT,
        encoding: "utf8",
        env: process.env,
        timeout: 550_000,
      },
    );
    assert.match(output, /5\/5 fixtures agree/);
  },
);
