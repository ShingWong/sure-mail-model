# sure-mail-model

**A storage-agnostic mail domain contract.** Canonical message, location,
thread and draft records; deterministic identity and thread rules; the v6
`SchemaInfo`; repository interfaces; and the raw-parser adapter. No parser
implementation, no IMAP/SMTP, no SQLite.

MIT. Public from day one: the records are reusable by a mail client, an
importer, an archive tool or a management surface, and none of them should have
to re-derive thread identity or draft semantics.

## What is here

| Path | What it owns |
|---|---|
| `schema/*.v1.json` | The record shapes. JSON Schema is the source of truth. |
| `fixtures/` | Synthetic, redacted examples for every record and the shared parser corpus. |
| `ts/src/` | Generated record types plus the pure helpers, adapter and repository interfaces. |
| `as/model.ts` | Generated AssemblyScript-compatible constants and field-name lists. |
| `scripts/` | Schema validation, TS/AS generation with `--check`, and the differential parity harness. |
| `docs/` | Invariants and the parity contract. |

## Records

- **`MessageRecord`** — one logical RFC 5322 message, not one mailbox copy.
- **`MessageLocationRecord`** — one copy of a message in a folder, with `uid`,
  `uidvalidity`, flags, durability and payload level.
- **`ThreadRecord`** — an account-scoped conversation.
- **`DraftRecord`** — an unsent or in-flight composition with its own lifecycle.
- **`Address`**, **`Attachment`**, **`Flags`** — shared value objects.

The same logical message can live in Inbox, Archive and All Mail without
duplicating its body, raw bytes, attachments or thread identity. That is why
`messages` and `message_locations` are separate.

## Identity

Ids are stored, deterministic and account-scoped. They are never derived again
by a mapper, and an upsert never reassigns one.

```
messages.id           account:<messageId>
                      account:content:<contentHash>
                      account:location:<folder>:<uidvalidity>:<uid>
message_locations.id  account:<folder>:<uidvalidity>:<uid>
threads.id            account:<threadRoot>
```

`threadRoot` is the first `References` id, else `In-Reply-To`, else the
message's own `Message-ID`, else a caller-supplied deterministic fallback. An
empty root is refused, so unrelated messages never collapse into one thread.
`uidvalidity` is part of every location id because `(folder, uid)` can identify
a different message after a reset.

The identity kind is recorded once (`message-id`, `content-hash`, `location`).
A later sync that sees the same message through another rule must not rewrite
the id or the kind.

## v6 storage contract

`STORAGE_SCHEMA` is a `SchemaInfo` with tables `accounts`, `folders`,
`messages`, `message_locations`, `threads` and `drafts`, plus the indexes the
v6 queries rely on:

```
ux_messages_id
ix_messages_account_thread
ix_messages_account_message_id
ix_messages_account_content_hash
ux_locations_uid
ix_locations_message
ix_locations_folder_date
ix_threads_account_last
ux_folders_account_path
messages_fts          (kind: "fts", messages(subject, fromaddr, body_text))
```

No SQL lives in this repository. The concrete SQLite DDL stays in `sure-mail`;
the model describes the shape, the indexes and the FTS column set. `messages`
must not be `WITHOUT ROWID`, because the external-content FTS table and its
triggers use `rowid`.

`sent_messages` is deliberately **not** in model v1. Send audit stays local to
`sure-mail` until another project needs it.

## Repositories

```ts
interface MailRepository {
  getMessage(id: string): Promise<MessageRecord | null>;
  listMessages(query: MessageQuery): Promise<MessageRecord[]>;
  getThread(threadId: string): Promise<ThreadRecord | null>;
  search(query: string): Promise<MessageRecord[]>;
}

interface DraftRepository {
  saveDraft(draft: SaveDraftInput): Promise<DraftRecord>;
  loadDraft(draftId: string): Promise<DraftRecord | null>;
  listDrafts(accountId: string): Promise<DraftRecord[]>;
  deleteDraft(draftId: string): Promise<boolean>;
  markSent(draftId: string, sentMessageId: string): Promise<DraftRecord | null>;
}
```

Synced messages, locations and threads are read-only from the UI's perspective.
Drafts, accounts and folders have real CRUD.

## Programmatic mail port

`MailPort` is the host-facing boundary for outbound submission and read-only
inbound attachment ingestion, with contract marker `MAIL_PORT_CONTRACT =
"mail-port.v1"`:

```ts
interface MailPort {
  sendOutbound(message: OutboundMessage): Promise<OutboundSendResult>;
  listInbound(query?: InboundQuery): Promise<InboundMessageSummary[]>;
  getInbound(messageId: string, accountId?: string | null): Promise<InboundMessage | null>;
  readInboundAttachment(messageId: string, partPath?: string | null, accountId?: string | null): Promise<InboundAttachment | null>;
  readInboundAttachments(messageId: string, accountId?: string | null): Promise<InboundAttachment[]>;
}
```

Outbound messages carry decoded `Uint8Array` attachments; inbound reads return
decoded bytes plus canonical record metadata and RFC 5322 provenance headers.
Inbound methods are strictly read-only (no flag writes, moves, deletes or
network I/O). The full semantics and a third-party adapter checklist are in
[`docs/MAIL-PORT.md`](docs/MAIL-PORT.md). `sure-mail` ships the reference
adapter over its WASM core and local store.

## Parser adapter

`sure-mime` stays a raw bounded parser with no model dependency. `adaptRawMessage`
is the single mapping from raw part/body events to the canonical record:

- first non-attachment `text/plain` → `text`;
- first non-attachment `text/html` → `html`;
- attachment metadata, addresses, subject, references and the derived thread;
- charset decoding through `TextDecoder`, with the same one-char-per-byte
  fallback the host port uses.

The adapter accepts the same `RawMessage` shape from any parser, so an importer
or the AssemblyScript product parser can use it without sharing code.

## Differential parser parity (OPEN-MAIL-010)

`npm run parity` parses the five shared fixtures twice:

1. `sure-mime` (Rust) → raw events → `adaptRawMessage`;
2. `sure-mail`'s AssemblyScript parser → `probeMime`.

Both are reduced to a canonical subset (subject, addresses, text, HTML,
attachment metadata, Message-ID and thread root) and compared field by field.
The corpus and its expected answers are in `fixtures/parity/`; the contract is
in [`docs/PARITY.md`](docs/PARITY.md). A missing checkout is a stated skip
(exit 2), never a green run.

## Commands

```bash
npm ci
npm run verify        # lint + generated drift + schema validation + tests
npm run parity        # differential oracle; needs sibling checkouts
npm run check:schemas # validate fixtures against schema/*.v1.json
npm run check:generated
```

`npm run parity` reads `SURE_WASM_CORE_DIR` and `SURE_MAIL_DIR`; it defaults to
sibling `../sure-wasm-core` and `../sure-mail` checkouts.

## Compatibility

- **`sure-factor`** — `SchemaInfo`/`IndexInfo` mirror the additive shapes in
  `@shing.wong/sure-factor@0.7.0`.
- **`sure-store`** — indexes use its declared `indexKinds`, and the FTS contract
  is rendered from its generic join/filter primitive (no mail names in
  `sure-store`).
- **`sure-state`** — every entity has a stored `id`; no mapper-derived ids.
- **`sure-wasm-core`** — the parser stays raw; this package owns the adapter.

## Versioning

Contract version `v1`, package version `0.2.0`. Additive fields are minor;
removing or changing the meaning of a record is major. Package `0.2.0` adds
the additive `MailPort` boundary and leaves record schemas unchanged.

## License

MIT.
