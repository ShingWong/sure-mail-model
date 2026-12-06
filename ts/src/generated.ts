// GENERATED FILE — do not edit by hand.
//
// Source: schema/*.v1.json
// Regenerate: node --experimental-strip-types scripts/generate-ts.mjs
//
// JSON Schema is the source of truth. `--check` fails when this file drifts.

export interface Address {
  name?: string | null
  address: string
}

export interface Attachment {
  filename: string
  contentType: string
  size: number
  disposition?: string | null
  contentId?: string | null
  partPath?: string | null
}

export interface DraftRecord {
  id?: string | null
  accountId: string
  mode: "new" | "reply" | "replyAll" | "forward"
  inReplyTo?: string | null
  references: string[]
  from?: Address | null
  to: Address[]
  cc: Address[]
  bcc: Address[]
  subject: string
  text: string
  attachments: Attachment[]
  status: "draft" | "sending" | "sent" | "failed"
  createdAt: number
  updatedAt: number
  sentMessageId?: string | null
}

export type Flags = string[]

export interface MessageLocationRecord {
  id: string
  messageId: string
  accountId: string
  folderId: string
  uid: number
  uidvalidity: number
  internalDate?: number | null
  size?: number | null
  flags: string[]
  durability: "local-only" | "server"
  payloadLevel: number
  source?: "imap" | "ingest" | "import" | null
}

export interface MessageRecord {
  id: string
  accountId: string
  threadId: string
  messageId?: string | null
  contentHash?: string | null
  identityKind: "message-id" | "content-hash" | "location"
  inReplyTo?: string | null
  references: string[]
  from?: Address | null
  to: Address[]
  cc: Address[]
  bcc: Address[]
  replyTo?: Address | null
  subject: string
  date?: number | null
  size?: number | null
  headers: Record<string, string[]>
  text?: string | null
  html?: string | null
  attachments: Attachment[]
  raw?: string | null
  payloadLevel: number
  createdAt: number
}

export interface ThreadRecord {
  id: string
  accountId: string
  rootMessageId?: string | null
  subject: string
  firstDate: number | null
  lastDate: number | null
  unreadCount: number
  flaggedCount: number
  messageIds: string[]
}
