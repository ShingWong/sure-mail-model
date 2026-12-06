// Deterministic, account-scoped identity rules.
//
// A record id is stored once and never reassigned. The parser may see the same
// message through a different rule on a later sync; that must not rewrite the
// original id or identity kind.

export type IdentityKind = "message-id" | "content-hash" | "location";

export interface MessageIdentityInput {
  accountId: string;
  messageId?: string | null;
  contentHash?: string | null;
  location?: {
    folder: string;
    uidvalidity: number;
    uid: number;
  };
}

export interface MessageIdentity {
  id: string;
  identityKind: IdentityKind;
}

/**
 * Normalize an RFC 5322 Message-ID: use the first `<...>` when present, trim
 * surrounding whitespace and angle brackets, and lowercase. Empty input is
 * null, never an empty thread root.
 */
export function normalizeMessageId(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed === "") return null;

  const start = trimmed.indexOf("<");
  if (start >= 0) {
    const end = trimmed.indexOf(">", start + 1);
    if (end > start + 1) {
      const inside = trimmed.slice(start + 1, end).trim().toLowerCase();
      if (inside !== "") return inside;
    }
  }

  const bare = trimmed.replace(/^<+|>+$/g, "").trim().toLowerCase();
  return bare === "" ? null : bare;
}

/** Every message id in a References/In-Reply-To value, in wire order. */
export function normalizeReferences(
  value: string | readonly string[] | null | undefined,
): string[] {
  if (value == null) return [];
  const source = typeof value === "string" ? [value] : value;
  const out: string[] = [];
  for (const item of source) {
    if (typeof item !== "string") continue;
    const ids = item.match(/<[^<>]+>/g);
    if (ids && ids.length > 0) {
      for (const id of ids) {
        const normalized = normalizeMessageId(id);
        if (normalized !== null) out.push(normalized);
      }
      continue;
    }
    const normalized = normalizeMessageId(item);
    if (normalized !== null) out.push(normalized);
  }
  return out;
}

/**
 * Resolve the stored identity of a logical message.
 *
 * Rules, in order: Message-ID, content hash, then the mailbox location. A
 * caller with none of them has no safe identity and is refused rather than
 * given a random or scan-order id.
 */
export function deriveMessageId(input: MessageIdentityInput): MessageIdentity {
  const accountId = requireSegment(input.accountId, "accountId");

  const messageId = normalizeMessageId(input.messageId);
  if (messageId !== null) {
    return { id: `${accountId}:${messageId}`, identityKind: "message-id" };
  }

  const contentHash = input.contentHash?.trim();
  if (contentHash) {
    return {
      id: `${accountId}:content:${contentHash}`,
      identityKind: "content-hash",
    };
  }

  if (input.location) {
    // The logical-message fallback carries the `location:` marker; the
    // message_locations row id is the shorter account:folder:uidvalidity:uid.
    return {
      id: [
        accountId,
        "location",
        requireSegment(input.location.folder, "folder"),
        requireInteger(input.location.uidvalidity, "uidvalidity"),
        requireInteger(input.location.uid, "uid"),
      ].join(":"),
      identityKind: "location",
    };
  }

  throw new Error(
    "deriveMessageId needs a Message-ID, a content hash, or a mailbox location",
  );
}

/** `account:folder:uidvalidity:uid` — the last-resort message and location id. */
export function deriveLocationId(
  accountId: string,
  folderId: string,
  uidvalidity: number,
  uid: number,
): string {
  return [
    requireSegment(accountId, "accountId"),
    requireSegment(folderId, "folderId"),
    requireInteger(uidvalidity, "uidvalidity"),
    requireInteger(uid, "uid"),
  ].join(":");
}

export interface ThreadIdentityInput {
  messageId?: string | null;
  inReplyTo?: string | null;
  references?: string | readonly string[] | null;
  /**
   * The message's own stored id, used only when no Message-ID header exists.
   * Thread roots are never empty, so unrelated messages cannot collapse.
   */
  fallbackId?: string | null;
}

/**
 * `threads.id` = `account:<threadRoot>`, where the root is the first
 * References id, else In-Reply-To, else the message's own Message-ID, else a
 * caller-supplied deterministic fallback (normally the message id).
 */
export function deriveThreadId(accountId: string, input: ThreadIdentityInput): string {
  const account = requireSegment(accountId, "accountId");
  const references = normalizeReferences(input.references);
  const root =
    references[0] ??
    normalizeMessageId(input.inReplyTo) ??
    normalizeMessageId(input.messageId) ??
    (input.fallbackId?.trim() || null);

  if (root === null) {
    throw new Error(
      "deriveThreadId needs a References root, In-Reply-To, Message-ID, or fallbackId",
    );
  }
  return `${account}:${root}`;
}

function requireSegment(value: string, name: string): string {
  const trimmed = value.trim();
  if (trimmed === "") throw new Error(`${name} must not be empty`);
  return trimmed;
}

function requireInteger(value: number, name: string): string {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer, got ${value}`);
  }
  return String(value);
}
