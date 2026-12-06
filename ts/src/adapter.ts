// Turn a raw parser's output into the canonical MessageRecord.
//
// `sure-mime` stays a raw bounded parser. This adapter is the only place that
// maps its part/body events to mail semantics: which text part is the body,
// which parts are attachments, and how a thread root is derived. A host that
// uses another parser (the AssemblyScript product parser, an importer) supplies
// the same RawMessage shape.

import type { Address, Attachment, MessageRecord } from "./generated.ts";
import {
  deriveMessageId,
  deriveThreadId,
  normalizeMessageId,
  normalizeReferences,
  type IdentityKind,
} from "./identity.ts";

export interface RawAddress {
  name: string | null;
  address: string;
}

export interface RawHeader {
  name: string;
  value: string;
}

export interface RawPart {
  /** Empty string for the root part, otherwise a dotted child path. */
  path: string;
  contentType: string | null;
  charset: string | null;
  disposition: string | null;
  filename: string | null;
  contentId: string | null;
  isAttachment: boolean;
  isMultipart: boolean;
  depth: number;
}

export interface RawAttachment {
  path: string;
  filename: string | null;
  contentType: string | null;
  disposition: string | null;
  contentId: string | null;
  /** Decoded size in bytes. */
  size: number;
}

export interface RawBody {
  path: string;
  /** Decoded transfer bytes, hex-encoded so the transport stays binary-safe. */
  hex: string;
}

export interface RawMessage {
  headers: RawHeader[];
  /** Subject after RFC 2047 decoding. */
  subject: string;
  from: RawAddress[];
  to: RawAddress[];
  cc: RawAddress[];
  bcc: RawAddress[];
  replyTo: RawAddress[];
  messageId: string | null;
  inReplyTo: string | null;
  references: string[];
  parts: RawPart[];
  bodies: RawBody[];
  attachments: RawAttachment[];
}

export interface AdaptOptions {
  accountId: string;
  /** Epoch milliseconds at which the logical message row was created. */
  createdAt: number;
  contentHash?: string | null;
  /** Used for the identity and thread fallback when no Message-ID exists. */
  location?: {
    folder: string;
    uidvalidity: number;
    uid: number;
  };
  size?: number | null;
  raw?: string | null;
  payloadLevel?: number;
}

/**
 * Map a raw parse to the canonical logical message. Location-specific fields
 * (folder, uid, flags, durability) belong to `MessageLocationRecord`, not here.
 */
export function adaptRawMessage(raw: RawMessage, options: AdaptOptions): MessageRecord {
  const accountId = options.accountId;
  const identity = deriveMessageId({
    accountId,
    messageId: raw.messageId,
    contentHash: options.contentHash,
    location: options.location,
  });

  const messageId = normalizeMessageId(raw.messageId);
  const referenceIds = normalizeReferences(raw.references);
  const threadId = deriveThreadId(accountId, {
    messageId,
    inReplyTo: raw.inReplyTo,
    references: referenceIds,
    fallbackId: identity.id,
  });

  const headers: Record<string, string[]> = {};
  for (const header of raw.headers) {
    const name = header.name.trim().toLowerCase();
    if (name === "") continue;
    (headers[name] ??= []).push(header.value);
  }

  const parts = new Map(raw.parts.map((part) => [part.path, part]));
  const bodies = new Map(raw.bodies.map((body) => [body.path, body.hex]));

  return {
    id: identity.id,
    accountId,
    threadId,
    messageId,
    contentHash: options.contentHash ?? null,
    identityKind: identity.identityKind satisfies IdentityKind,
    inReplyTo: normalizeMessageId(raw.inReplyTo),
    references: referenceIds,
    from: firstAddress(raw.from),
    to: raw.to.map(toAddress),
    cc: raw.cc.map(toAddress),
    bcc: raw.bcc.map(toAddress),
    replyTo: firstAddress(raw.replyTo),
    subject: raw.subject,
    date: parseDate(headers["date"]?.[0]),
    size: options.size ?? null,
    headers,
    text: firstTextBody(parts, bodies, "text/plain"),
    html: firstTextBody(parts, bodies, "text/html"),
    attachments: raw.attachments.map(toAttachment),
    raw: options.raw ?? null,
    payloadLevel: options.payloadLevel ?? 3,
    createdAt: options.createdAt,
  };
}

function firstAddress(addresses: readonly RawAddress[]): Address | null {
  const first = addresses[0];
  return first ? toAddress(first) : null;
}

function toAddress(address: RawAddress): Address {
  return {
    name: address.name ?? null,
    address: address.address,
  };
}

function toAttachment(attachment: RawAttachment): Attachment {
  return {
    filename: attachment.filename?.trim() || "attachment",
    contentType: attachment.contentType?.trim() || "application/octet-stream",
    size: Number.isFinite(attachment.size) ? Math.max(0, attachment.size) : 0,
    disposition: attachment.disposition ?? null,
    contentId: attachment.contentId ?? null,
    partPath: attachment.path === "" ? null : attachment.path,
  };
}

function firstTextBody(
  parts: ReadonlyMap<string, RawPart>,
  bodies: ReadonlyMap<string, string>,
  contentType: string,
): string | null {
  for (const [path, part] of parts) {
    if (part.isAttachment || part.isMultipart) continue;
    if ((part.contentType ?? "text/plain").toLowerCase() !== contentType) continue;
    const hex = bodies.get(path);
    if (hex === undefined) continue;
    return decodeBytes(hex, part.charset ?? "utf-8");
  }
  return null;
}

function parseDate(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function decodeBytes(hex: string, charset: string): string {
  const bytes = decodeHex(hex);
  const normalized = charset.toLowerCase() === "us-ascii" ? "utf-8" : charset;
  try {
    return new TextDecoder(normalized).decode(bytes);
  } catch {
    // Same fallback as the host port: preserve one char per byte rather than
    // dropping the body because a charset is unknown.
    let out = "";
    for (const byte of bytes) out += String.fromCharCode(byte);
    return out;
  }
}

export function decodeHex(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) {
    throw new Error("decodeHex: input must be an even-length hex string");
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}
