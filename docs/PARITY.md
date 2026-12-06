# Differential parser parity (OPEN-MAIL-010)

## Why

`sure-wasm-core`'s `sure-mime` and `sure-mail`'s AssemblyScript parser both
claim to parse the supported MIME subset. A standard model without a
differential oracle would only standardize whichever parser happened to write
the fixture. This harness runs both over the same corpus and reports every
difference.

## The corpus

`fixtures/parity/*.eml` is the five-message shared corpus:

| Fixture | Exercises |
|---|---|
| `ascii-simple.eml` | plain text, address headers |
| `nested-multipart.eml` | `multipart/mixed` + `multipart/alternative`, PDF attachment |
| `reply-chain.eml` | `In-Reply-To` / `References` thread root |
| `unicode-attachment.eml` | RFC 2231 filename, base64 attachment |
| `utf8-quoted.eml` | RFC 2047 encoded words, quoted-printable body |

The files are synthetic and contain no real addresses or personal data.

## The two sides

### Rust

`scripts/parity/main.rs` is compiled into a throwaway crate that depends on the
sibling `sure-wasm-core/crates/sure-mime`. It uses the streaming event API, not
`parse_message`, because the model needs per-part bodies to choose the first
`text/plain` and first `text/html` the same way the product parser does.

It emits:

- root headers (name + unfolded value);
- decoded subject and parsed address lists;
- normalized `Message-ID`, `In-Reply-To` and `References`;
- part metadata (path, content type, charset, disposition, filename,
  content-id, attachment/multipart flags, depth);
- decoded body bytes per part, hex-encoded;
- attachment metadata and decoded size.

It knows nothing about the model; it is a raw-parser bridge.

### AssemblyScript

`scripts/parity.mjs` loads the compiled product parser through
`sure-mail/packages/core/test/helpers/load.mjs` and calls `probeMime`, which is
the same parser `imap.fetch` and `mime.parse` use. The probe supplies the host
`decode_text` port through `TextDecoder`.

## The comparison

Both sides are reduced to the same canonical subset:

```
subject
from[], to[], cc[]
bodyText, bodyHtml
attachments[]   (filename, contentType, size)
messageId
threadRoot      (model threadId minus the account prefix, or AS threadKey)
```

The model side runs `adaptRawMessage`; the AssemblyScript side is the probe
output. The harness prints a field path for every difference, compares against
`fixtures/parity/expected.json` (a corpus guard for fixture edits), and exits:

- `0` — every fixture agrees;
- `1` — a divergence or expectation drift;
- `2` — a checkout, build or toolchain is missing (a stated skip).

## Running it

```bash
SURE_WASM_CORE_DIR=../sure-wasm-core \
SURE_MAIL_DIR=../sure-mail \
  npm run parity
```

The product parser must be built first:

```bash
npm run build --workspace @shing.wong/sure-mail-core
```

CI pins the public `sure-wasm-core` and `sure-mail` snapshots and runs the same
command. A snapshot move is a deliberate follow-up, not a silent input.

## What it does not compare

- Attachment bytes (only metadata and decoded size).
- Full header JSON (the AS probe exposes only the identity headers).
- DKIM canonicalization, charset tables beyond the fixtures, or malformed-input
  refusals.
- UI-facing formatting or search ranking.

Those are separate contracts. This gate is about the canonical mail record.

## Divergence policy

A real divergence is a product decision, not a reason to loosen the comparison:

1. Fix the parser that is wrong for the supported subset.
2. If the difference is a deliberate scope difference, record it here with the
   fixture, the field and the reason, and update the expected answer.
3. Never skip a fixture silently. A skip must say what was not run and why.
