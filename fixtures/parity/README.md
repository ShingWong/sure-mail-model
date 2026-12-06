# Shared parser-parity corpus

These five messages are the same synthetic fixtures used by
`sure-wasm-core/crates/sure-mime/tests/fixtures/parity/` and by
`sure-mail/packages/core/test/fixtures/mime/`. They are MIT-licensed and contain
no real addresses or personal data.

The differential harness (`scripts/parity.mjs`) parses each fixture twice:

1. `sure-mime` (Rust) through the raw event stream, then `adaptRawMessage`;
2. `sure-mail`'s AssemblyScript parser through its `probeMime` export.

It compares the canonical subset in `expected.json` and reports every
divergence. See `docs/PARITY.md`.
