// @shing.wong/sure-mail-model — the storage-agnostic mail domain contract.

export type {
  Address,
  Attachment,
  DraftRecord,
  Flags,
  MessageLocationRecord,
  MessageRecord,
  ThreadRecord,
} from "./generated.ts";

export {
  deriveLocationId,
  deriveMessageId,
  deriveThreadId,
  normalizeMessageId,
  normalizeReferences,
} from "./identity.ts";
export type {
  IdentityKind,
  MessageIdentity,
  MessageIdentityInput,
  ThreadIdentityInput,
} from "./identity.ts";

export {
  FLAG_VOCABULARY,
  addFlag,
  hasFlag,
  normalizeFlag,
  normalizeFlags,
  removeFlag,
} from "./flags.ts";
export type { Flag, KnownFlag } from "./flags.ts";

export {
  STORAGE_INDEXES,
  STORAGE_SCHEMA,
  STORAGE_TABLES,
} from "./schema-info.ts";
export type {
  ColumnInfo,
  IndexInfo,
  IndexKind,
  SchemaInfo,
  TableInfo,
} from "./schema-types.ts";

export type {
  DraftRepository,
  MailRepository,
  MessageQuery,
  SaveDraftInput,
} from "./repository.ts";

export { adaptRawMessage, decodeHex } from "./adapter.ts";
export type {
  AdaptOptions,
  RawAddress,
  RawAttachment,
  RawBody,
  RawHeader,
  RawMessage,
  RawPart,
} from "./adapter.ts";

export { MAIL_PORT_CONTRACT } from "./mail-port.ts";
export type {
  InboundAttachment,
  InboundMessage,
  InboundMessageSummary,
  InboundQuery,
  MailPort,
  OutboundAttachment,
  OutboundMessage,
  OutboundRecipientResult,
  OutboundSendResult,
} from "./mail-port.ts";
