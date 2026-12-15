# sure-mail-model — invariants

> Status: specified · Contract version 1 · Package 0.2.0 · License MIT
> Source of truth: `schema/*.v1.json`, `ts/src/schema-info.ts` and
> `fixtures/parity/expected.json`. The JSON wins on any disagreement.

## 1. Purpose

State the enforceable claims behind the mail domain contract: record shapes,
identity and thread rules, the v6 storage surface, draft lifecycle, and the
differential parser oracle. The model is storage-agnostic: it describes records
and a schema, not a database or a parser.

## 2. Non-goals

- Not a MIME/RFC 5322 parser. `sure-wasm-core` owns the raw parser.
- Not an IMAP/SMTP client, local store, migration engine or retention planner.
- Not a UI model or a code generator for forms.
- Not a home for `sure-mail`'s concrete SQLite DDL.
- Not a place for send audit (`sent_messages` is deferred to `sure-mail`).

## 3. Owned state

| State | Owner | Notes |
|---|---|---|
| `schema/*.v1.json` | this part | canonical record shapes |
| `ts/src/generated.ts` | this part | generated from the schemas |
| `as/model.ts` | this part | generated constants for the AS core |
| `fixtures/` | this part | synthetic/redacted examples |
| `fixtures/parity/` | this part + parser repos | shared corpus and expected canonical subset |
| `ts/src/schema-info.ts` | this part | v6 `SchemaInfo`; no SQL |
| concrete DDL, migrations, queries | `sure-mail` | consumer |
| raw parser implementation | `sure-wasm-core` | no model dependency |

## 4. Invariants

| ID | Statement | Type | Enforcement | Evidence |
|---|---|---|---|---|
| `SURE-MAIL-MODEL-001` | A record id is stored once, deterministic and account-scoped. A mapper never derives it. | identity | unit tests + schema | `test/model.test.mjs`, `ts/src/identity.ts` |
| `SURE-MAIL-MODEL-002` | `messages.id` uses Message-ID, else content hash, else location; `identity_kind` records the rule. | identity | unit tests | `deriveMessageId`, `fixtures/message/*` |
| `SURE-MAIL-MODEL-003` | An upsert never reassigns `id` or `identity_kind`. | identity | consumer contract | README §Identity, `message.v1.json` |
| `SURE-MAIL-MODEL-004` | `message_locations.id` is `account:folder:uidvalidity:uid`; `uidvalidity` is part of every location key. | identity | unit tests | `deriveLocationId`, `fixtures/message-location/*` |
| `SURE-MAIL-MODEL-005` | `threads.id` is `account:<threadRoot>`; the root is the first References id, else In-Reply-To, else Message-ID, else a deterministic fallback. Empty roots are refused. | threading | unit tests | `deriveThreadId`, `fixtures/thread/project.json` |
| `SURE-MAIL-MODEL-006` | The same logical message may have several locations; body, raw bytes, attachments and thread identity are not duplicated. | storage | schema + fixtures | `message.v1.json`, `message-location.v1.json` |
| `SURE-MAIL-MODEL-007` | Drafts have a separate repository and lifecycle (`draft` → `sending` → `sent` / `failed`). | drafts | schema + interface | `draft.v1.json`, `DraftRepository` |
| `SURE-MAIL-MODEL-008` | `SchemaInfo.indexes` is additive and optional; the v6 logical indexes are declared with `kind` in `btree \| partial \| expression \| fts`. | schema | unit tests | `ts/src/schema-info.ts`, `test/model.test.mjs` |
| `SURE-MAIL-MODEL-009` | JSON Schema is the source of truth; generated TS and AS are checked in and drift-gated. | generated | `check:generated` | `scripts/generate-ts.mjs`, `scripts/generate-as.mjs` |
| `SURE-MAIL-MODEL-010` | Every fixture validates against its schema. | fixtures | `check:schemas` | `scripts/validate-fixtures.mjs` |
| `SURE-MAIL-MODEL-011` | The shared corpus produces the same canonical subset from `sure-mime` and `sure-mail`'s parser, or the divergence is reported. | parity | `npm run parity` + CI job | `scripts/parity.mjs`, `fixtures/parity/expected.json` |
| `SURE-MAIL-MODEL-012` | No consumer table or column name is required from `sure-store`; the model owns the mail vocabulary. | layering | review + no SQL | README §v6, `sure-store` 0.5.0 generic joins |
| `SURE-MAIL-MODEL-013` | Addresses and attachments are JSON columns in v1. Normalizing them into child tables is a future, additive change. | storage | schema + README | `message.v1.json`, `draft.v1.json` |
| `SURE-MAIL-MODEL-014` | `messages` is not `WITHOUT ROWID`; external-content FTS uses `rowid`. | storage | consumer contract | README §v6, `STORAGE_SCHEMA` |
| `SURE-MAIL-MODEL-015` | `sent_messages` is not part of model v1. | scope | review | README §v6 |
| `SURE-MAIL-MODEL-016` | `MailPort` (`MAIL_PORT_CONTRACT = "mail-port.v1"`) is the only host-facing outbound/inbound boundary: `sendOutbound` submits mail, while `listInbound`/`getInbound`/`readInboundAttachment`/`readInboundAttachments` are read-only (no flag writes, moves, deletes or network I/O). | boundary | contract + reference adapter tests | `ts/src/mail-port.ts`, `docs/MAIL-PORT.md`, `test/mail-port.test.mjs` | specified |

## 5. Identity and thread rules

### Message identity

```
1. messageId  -> account:<normalized messageId>
2. contentHash -> account:content:<hash>
3. location    -> account:location:<folder>:<uidvalidity>:<uid>
```

`normalizeMessageId` uses the first `<...>`, strips whitespace and angle
brackets, and lowercases. Empty input is `null`, never an empty id.

### Location identity

```
account:<folder>:<uidvalidity>:<uid>
```

The natural key is `(account, folder, uid, uidvalidity)`; the id puts
`uidvalidity` before `uid` because a reset invalidates `(folder, uid)`.

### Thread identity

```
account:<threadRoot>
threadRoot = first References id
          ?? In-Reply-To
          ?? own Message-ID
          ?? deterministic fallback (normally messages.id)
```

An empty root is a refusal, not a shared "unthreaded" bucket.

## 6. Storage contract

Tables: `accounts`, `folders`, `messages`, `message_locations`, `threads`,
`drafts`.

Indexes: `ux_messages_id`, `ix_messages_account_thread`,
`ix_messages_account_message_id`, `ix_messages_account_content_hash`,
`ux_locations_uid`, `ix_locations_message`, `ix_locations_folder_date`,
`ix_threads_account_last`, `ux_folders_account_path`, `messages_fts`.

`ix_locations_folder_date` is descending (`internaldate DESC, uid DESC`) in the
concrete DDL. `IndexInfo` records the columns and their order, not sort
direction; that is a documented limitation of the shared index shape, not a
second source of truth.

## 7. Parser parity

See [`PARITY.md`](PARITY.md). The Rust parser stays raw; the model owns the
adapter. A standard model without parity would only standardize inconsistent
data.

## 8. Versioning

Contract version `v1`. Additive fields are minor; removing a field or changing
its meaning is major. The package version is independent of the contract
version.
