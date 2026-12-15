# Programmatic mail port (`MailPort`)

<!-- SPDX-License-Identifier: MIT -->

Contract marker: `MAIL_PORT_CONTRACT = "mail-port.v1"`.

`MailPort` is the transport-neutral boundary a host adapter implements so a
consumer such as an accounting product can send outbound mail and ingest
inbound attachments without duplicating IMAP, SMTP or MIME logic. The model
owns only the TypeScript contract; `sure-mail` owns the reference adapter over
its WASM core and local store.

## Surface

```ts
interface MailPort {
  sendOutbound(message: OutboundMessage): Promise<OutboundSendResult>;
  listInbound(query?: InboundQuery): Promise<InboundMessageSummary[]>;
  getInbound(messageId: string, accountId?: string | null): Promise<InboundMessage | null>;
  readInboundAttachment(
    messageId: string,
    partPath?: string | null,
    accountId?: string | null,
  ): Promise<InboundAttachment | null>;
  readInboundAttachments(
    messageId: string,
    accountId?: string | null,
  ): Promise<InboundAttachment[]>;
}
```

### Outbound

`OutboundMessage` carries the MIME build inputs (`from`, `to`, `cc`, `bcc`,
`subject`, `text`, `html`, attachments as decoded `Uint8Array` bytes) plus
optional threading (`inReplyTo`, `references`) and deterministic build values
(`date`, `messageId`). The adapter maps bytes to the MIME transfer encoding,
runs the host's send flow (build → SMTP → Sent append → send audit), and
returns the server outcome, including whether the Sent copy was appended.

### Inbound (read-only)

- `listInbound` finds locally stored messages, newest first, filtered by
  account, folder, date bounds, unread state and attachment presence.
- `getInbound` returns the full canonical view with RFC 5322 provenance
  headers (`Record<string, string[]>`) and attachment metadata.
- `readInboundAttachment` decodes one attachment by MIME `partPath`; a single
  attachment may be selected without a path.
- `readInboundAttachments` decodes every attachment of one message.

Inbound operations are **read-only**. An implementation must not send or
append mail, mark messages read, mutate flags, move or delete messages, or
perform network I/O in these methods. They read the host's local store.

## Third-party host checklist

1. Return canonical stored ids (`MessageRecord.id`) from `listInbound` and
   accept them in `getInbound` / `readInboundAttachment*`.
2. Preserve `partPath` on every attachment so repeated reads select the same
   MIME part.
3. Return provenance headers unchanged in wire order, lowercased by name.
4. Keep inbound methods local and side-effect free.
5. Reject ambiguous attachment reads (multiple attachments without a
   `partPath`) with a clear error instead of guessing.
