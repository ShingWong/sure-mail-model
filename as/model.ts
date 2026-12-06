// GENERATED FILE — do not edit by hand.
//
// Source: schema/*.v1.json and ts/src/schema-info.ts
// Regenerate: node --experimental-strip-types scripts/generate-as.mjs
//
// AssemblyScript-compatible constants only: no nullable primitives, no
// runtime imports. Record field lists are functions so they allocate at call
// time rather than as mutable global arrays.

export const MODEL_VERSION: string = "1";

// Identity kinds.
export const IDENTITY_KIND_MESSAGE_ID: string = "message-id";
export const IDENTITY_KIND_CONTENT_HASH: string = "content-hash";
export const IDENTITY_KIND_LOCATION: string = "location";

// Message location durability and source.
export const DURABILITY_LOCAL_ONLY: string = "local-only";
export const DURABILITY_SERVER: string = "server";

export const LOCATION_SOURCE_IMAP: string = "imap";
export const LOCATION_SOURCE_INGEST: string = "ingest";
export const LOCATION_SOURCE_IMPORT: string = "import";

// Draft modes and lifecycle.
export const DRAFT_MODE_NEW: string = "new";
export const DRAFT_MODE_REPLY: string = "reply";
export const DRAFT_MODE_REPLY_ALL: string = "replyAll";
export const DRAFT_MODE_FORWARD: string = "forward";

export const DRAFT_STATUS_DRAFT: string = "draft";
export const DRAFT_STATUS_SENDING: string = "sending";
export const DRAFT_STATUS_SENT: string = "sent";
export const DRAFT_STATUS_FAILED: string = "failed";

export const FLAG_SEEN: string = "seen";
export const FLAG_ANSWERED: string = "answered";
export const FLAG_FLAGGED: string = "flagged";
export const FLAG_DELETED: string = "deleted";
export const FLAG_DRAFT: string = "draft";
export const FLAG_RECENT: string = "recent";

export function knownFlags(): string[] {
  return ["seen", "answered", "flagged", "deleted", "draft", "recent"];
}

export function addressFields(): string[] {
  return ["name", "address"];
}
export function attachmentFields(): string[] {
  return ["filename", "contentType", "size", "disposition", "contentId", "partPath"];
}
export function messageRecordFields(): string[] {
  return ["id", "accountId", "threadId", "messageId", "contentHash", "identityKind", "inReplyTo", "references", "from", "to", "cc", "bcc", "replyTo", "subject", "date", "size", "headers", "text", "html", "attachments", "raw", "payloadLevel", "createdAt"];
}
export function messageLocationRecordFields(): string[] {
  return ["id", "messageId", "accountId", "folderId", "uid", "uidvalidity", "internalDate", "size", "flags", "durability", "payloadLevel", "source"];
}
export function threadRecordFields(): string[] {
  return ["id", "accountId", "rootMessageId", "subject", "firstDate", "lastDate", "unreadCount", "flaggedCount", "messageIds"];
}
export function draftRecordFields(): string[] {
  return ["id", "accountId", "mode", "inReplyTo", "references", "from", "to", "cc", "bcc", "subject", "text", "attachments", "status", "createdAt", "updatedAt", "sentMessageId"];
}

export const TABLE_ACCOUNTS: string = "accounts";
export const TABLE_FOLDERS: string = "folders";
export const TABLE_MESSAGES: string = "messages";
export const TABLE_MESSAGE_LOCATIONS: string = "message_locations";
export const TABLE_THREADS: string = "threads";
export const TABLE_DRAFTS: string = "drafts";

export function tableNames(): string[] {
  return ["accounts", "folders", "messages", "message_locations", "threads", "drafts"];
}

export const INDEX_UX_MESSAGES_ID: string = "ux_messages_id";
export const INDEX_IX_MESSAGES_ACCOUNT_THREAD: string = "ix_messages_account_thread";
export const INDEX_IX_MESSAGES_ACCOUNT_MESSAGE_ID: string = "ix_messages_account_message_id";
export const INDEX_IX_MESSAGES_ACCOUNT_CONTENT_HASH: string = "ix_messages_account_content_hash";
export const INDEX_UX_LOCATIONS_UID: string = "ux_locations_uid";
export const INDEX_IX_LOCATIONS_MESSAGE: string = "ix_locations_message";
export const INDEX_IX_LOCATIONS_FOLDER_DATE: string = "ix_locations_folder_date";
export const INDEX_IX_THREADS_ACCOUNT_LAST: string = "ix_threads_account_last";
export const INDEX_UX_FOLDERS_ACCOUNT_PATH: string = "ux_folders_account_path";
export const INDEX_MESSAGES_FTS: string = "messages_fts";

export function indexNames(): string[] {
  return ["ux_messages_id", "ix_messages_account_thread", "ix_messages_account_message_id", "ix_messages_account_content_hash", "ux_locations_uid", "ix_locations_message", "ix_locations_folder_date", "ix_threads_account_last", "ux_folders_account_path", "messages_fts"];
}

export const MESSAGES_FTS_TABLE: string = "messages_fts";
export function messagesFtsColumns(): string[] {
  return ["subject", "fromaddr", "body_text"];
}
