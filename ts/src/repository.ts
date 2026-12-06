// Storage-agnostic repository interfaces. Implementations live in `sure-mail`
// (or another host); this package owns only the contract.

import type { DraftRecord, MessageRecord, ThreadRecord } from "./generated.ts";

export interface MessageQuery {
  accountId: string;
  folderId?: string;
  threadId?: string;
  /** Return messages before this epoch-ms date, newest first. */
  before?: number | null;
  limit?: number;
  unreadOnly?: boolean;
}

/**
 * Read-only mail access. Synced messages, locations and threads are not CRUD
 * entities from the UI's perspective.
 */
export interface MailRepository {
  getMessage(id: string): Promise<MessageRecord | null>;
  listMessages(query: MessageQuery): Promise<MessageRecord[]>;
  getThread(threadId: string): Promise<ThreadRecord | null>;
  search(query: string): Promise<MessageRecord[]>;
}

/** Fields a host supplies when saving; the repository owns ids and timestamps. */
export type SaveDraftInput = Omit<
  DraftRecord,
  "id" | "status" | "createdAt" | "updatedAt" | "sentMessageId"
> & {
  id?: string | null;
  status?: DraftRecord["status"];
  createdAt?: number;
  updatedAt?: number;
  sentMessageId?: string | null;
};

/**
 * Drafts have their own lifecycle. `saveDraft` is insert-or-update and returns
 * the stored record (including the id); `markSent` records the send audit
 * without deleting the draft.
 */
export interface DraftRepository {
  saveDraft(draft: SaveDraftInput): Promise<DraftRecord>;
  loadDraft(draftId: string): Promise<DraftRecord | null>;
  listDrafts(accountId: string): Promise<DraftRecord[]>;
  deleteDraft(draftId: string): Promise<boolean>;
  markSent(draftId: string, sentMessageId: string): Promise<DraftRecord | null>;
}
