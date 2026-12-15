// SPDX-License-Identifier: MIT
//
// Programmatic mail boundary (contract: mail-port.v1).
//
// A host adapter exposes this boundary so products such as an accounting
// system can submit outbound mail and ingest inbound attachments without
// duplicating IMAP, SMTP or MIME logic. The contract is transport-neutral:
// implementations may run sure-mail's WASM core, another local store, or a
// remote bridge, as long as the documented semantics hold.

import type { Address, Attachment } from "./generated.ts";

/** Version marker for the programmatic boundary described in this module. */
export const MAIL_PORT_CONTRACT = "mail-port.v1" as const;

/** One decoded outbound attachment. */
export interface OutboundAttachment {
  filename: string;
  contentType?: string | null;
  /** Raw decoded bytes; the host encodes them at the MIME boundary. */
  bytes: Uint8Array;
}

/** A composed message submitted for outbound delivery. */
export interface OutboundMessage {
  /** Account to send from; omit when the adapter has a default account. */
  accountId?: string | null;
  from: Address;
  to: Address[];
  cc?: Address[];
  bcc?: Address[];
  subject?: string;
  text?: string | null;
  html?: string | null;
  attachments?: OutboundAttachment[];
  inReplyTo?: string | null;
  references?: string[] | string | null;
  /** Optional RFC 5322 Date header value (for deterministic builds). */
  date?: string | null;
  /** Optional RFC 5322 Message-ID (with or without angle brackets). */
  messageId?: string | null;
}

/** Per-recipient SMTP outcome. */
export interface OutboundRecipientResult {
  address: string;
  code: number;
  accepted: boolean;
  detail?: string | null;
}

/** Result of one accepted outbound submission. */
export interface OutboundSendResult {
  messageId: string;
  size: number;
  queueId?: string | null;
  recipients: OutboundRecipientResult[];
  /** Detected Sent folder, or null when no copy was filed there. */
  sentFolder: string | null;
  sentUid: number;
  appended: boolean;
  appendNote?: string | null;
  /** Account that performed the send, when known. */
  accountId?: string | null;
}

/** Filters for read-only inbound discovery. */
export interface InboundQuery {
  /** Account to read; omit when the adapter has a default account. */
  accountId?: string | null;
  /** Folder path filter; omit to include every folder in the account store. */
  folder?: string | null;
  /** Inclusive lower bound on mailbox date (epoch milliseconds). */
  since?: number | null;
  /** Exclusive upper bound on mailbox date (epoch milliseconds). */
  before?: number | null;
  unreadOnly?: boolean;
  hasAttachments?: boolean;
  limit?: number;
}

/** Summary row returned by `listInbound`. */
export interface InboundMessageSummary {
  /** Canonical stored message id (`MessageRecord.id`). */
  id: string;
  accountId: string;
  folder: string;
  uid: number;
  uidvalidity: number;
  threadId: string;
  messageId: string | null;
  subject: string;
  from: Address | null;
  to: Address[];
  /** RFC 5322 Date header as epoch milliseconds, when parseable. */
  date: number | null;
  /** Mailbox INTERNALDATE as epoch milliseconds, when available. */
  internalDate: number | null;
  size: number | null;
  flags: string[];
  hasAttachments: boolean;
  attachmentCount: number;
}

/** Full read-only inbound message record with provenance headers. */
export interface InboundMessage extends InboundMessageSummary {
  inReplyTo: string | null;
  references: string[];
  cc: Address[];
  /** Lowercased RFC 5322 header names to unfolded values in wire order. */
  headers: Record<string, string[]>;
  text: string | null;
  html: string | null;
  attachments: Attachment[];
  /** True when the raw RFC 5322 message is still present in the local store. */
  rawAvailable: boolean;
}

/** One decoded inbound attachment. */
export interface InboundAttachment extends Attachment {
  /** Raw decoded bytes. */
  bytes: Uint8Array;
}

/**
 * Programmatic mail boundary.
 *
 * - `sendOutbound` composes and submits one message, files the Sent copy when
 *   the host supports it, and records the host's send audit.
 * - `listInbound`, `getInbound`, `readInboundAttachment` and
 *   `readInboundAttachments` are strictly read-only: they must not mark mail
 *   read, mutate flags, move or delete messages, or contact the network. They
 *   read the host's local store.
 * - Attachment identity is the stable MIME `partPath`; when a message has one
 *   attachment, `partPath` may be omitted from `readInboundAttachment`.
 */
export interface MailPort {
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
