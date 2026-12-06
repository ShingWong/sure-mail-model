// The v6 relational storage contract for `sure-mail`, expressed as the same
// `SchemaInfo` shape `@shing.wong/sure-factor` introspects and `sure-store`
// names as the candidate shared schema surface. No SQL lives here; the concrete
// SQLite DDL stays in `sure-mail`'s schema module.

import type { ColumnInfo, IndexInfo, SchemaInfo, TableInfo } from "./schema-types.ts";

type ColumnOptions = Partial<Omit<ColumnInfo, "columnName" | "dataType">>;

function column(columnName: string, dataType: string, options: ColumnOptions = {}): ColumnInfo {
  return {
    columnName,
    dataType,
    isNullable: options.isNullable ?? false,
    maxLength: options.maxLength ?? null,
    defaultValue: options.defaultValue ?? null,
    isPrimaryKey: options.isPrimaryKey ?? false,
    foreignKey: options.foreignKey ?? null,
    ...(options.comment !== undefined ? { comment: options.comment } : {}),
    ...(options.group !== undefined ? { group: options.group } : {}),
    ...(options.enumValues !== undefined ? { enumValues: options.enumValues } : {}),
  };
}

function table(tableName: string, columns: ColumnInfo[]): TableInfo {
  return { tableName, schema: "public", columns };
}

const messageIdentityKinds = ["message-id", "content-hash", "location"];
const durabilityKinds = ["local-only", "server"];
const draftModes = ["new", "reply", "replyAll", "forward"];
const draftStatuses = ["draft", "sending", "sent", "failed"];
const locationSources = ["imap", "ingest", "import"];

export const STORAGE_TABLES: TableInfo[] = [
  table("accounts", [
    column("id", "text", { isPrimaryKey: true }),
    column("address", "text"),
    column("host", "text"),
    column("port", "integer", { defaultValue: "993" }),
    column("tls", "integer", { defaultValue: "1" }),
    column("user", "text"),
    column("auth", "text", { defaultValue: "'plain'" }),
    column("password", "text", { isNullable: true }),
    column("setup_source", "text", { isNullable: true }),
    column("smtp_host", "text", { isNullable: true }),
    column("smtp_port", "integer", { isNullable: true }),
    column("socket_type", "text", { isNullable: true }),
    column("smtp_socket_type", "text", { isNullable: true }),
  ]),
  table("folders", [
    column("id", "text", { isPrimaryKey: true }),
    column("account_id", "text", {
      foreignKey: { table: "accounts", column: "id" },
    }),
    column("path", "text"),
    column("name", "text"),
    column("delimiter", "text", { isNullable: true }),
    column("flags", "text", { defaultValue: "'[]'" }),
    column("uidvalidity", "integer", { isNullable: true }),
    column("last_seen_uid", "integer", { defaultValue: "0" }),
  ]),
  table("messages", [
    column("id", "text", { isPrimaryKey: true }),
    column("account_id", "text", {
      foreignKey: { table: "accounts", column: "id" },
    }),
    column("thread_id", "text"),
    column("message_id", "text", { isNullable: true }),
    column("content_hash", "text", { isNullable: true }),
    column("identity_kind", "text", { enumValues: messageIdentityKinds }),
    column("in_reply_to", "text", { isNullable: true }),
    column("references_hdr", "text", { isNullable: true }),
    column("headers", "text", { defaultValue: "'{}'" }),
    column("subject", "text", { isNullable: true }),
    column("fromaddr", "text", { isNullable: true }),
    column("toaddr", "text", { isNullable: true }),
    column("ccaddr", "text", { isNullable: true }),
    column("bccaddr", "text", { isNullable: true }),
    column("reply_to", "text", { isNullable: true }),
    column("body_text", "text", { isNullable: true }),
    column("body_html", "text", { isNullable: true }),
    column("attachments", "text", { defaultValue: "'[]'" }),
    column("raw", "text", { isNullable: true }),
    column("created_at", "integer"),
  ]),
  table("message_locations", [
    column("id", "text", { isPrimaryKey: true }),
    column("message_id", "text", {
      foreignKey: { table: "messages", column: "id" },
    }),
    column("account_id", "text", {
      foreignKey: { table: "accounts", column: "id" },
    }),
    column("folder_id", "text", {
      foreignKey: { table: "folders", column: "id" },
    }),
    column("uid", "integer"),
    column("uidvalidity", "integer"),
    column("internaldate", "integer", { isNullable: true }),
    column("size", "integer", { isNullable: true }),
    column("flags", "text", { defaultValue: "'[]'" }),
    column("durability", "text", {
      defaultValue: "'local-only'",
      enumValues: durabilityKinds,
    }),
    column("payload_level", "integer", { defaultValue: "3" }),
    column("source", "text", { isNullable: true, enumValues: locationSources }),
  ]),
  table("threads", [
    column("id", "text", { isPrimaryKey: true }),
    column("account_id", "text", {
      foreignKey: { table: "accounts", column: "id" },
    }),
    column("root_message_id", "text", { isNullable: true }),
    column("subject", "text", { isNullable: true }),
    column("first_date", "integer", { isNullable: true }),
    column("last_date", "integer", { isNullable: true }),
    column("unread_count", "integer", { defaultValue: "0" }),
    column("flagged_count", "integer", { defaultValue: "0" }),
  ]),
  table("drafts", [
    column("id", "text", { isPrimaryKey: true }),
    column("account_id", "text", {
      foreignKey: { table: "accounts", column: "id" },
    }),
    column("mode", "text", { enumValues: draftModes }),
    column("in_reply_to", "text", { isNullable: true }),
    column("references_hdr", "text", { isNullable: true }),
    column("subject", "text", { isNullable: true }),
    column("fromaddr", "text"),
    column("toaddrs", "text", { defaultValue: "'[]'" }),
    column("ccaddrs", "text", { defaultValue: "'[]'" }),
    column("bccaddrs", "text", { defaultValue: "'[]'" }),
    column("body_text", "text", { isNullable: true }),
    column("attachments", "text", { defaultValue: "'[]'" }),
    column("status", "text", {
      defaultValue: "'draft'",
      enumValues: draftStatuses,
    }),
    column("sent_message_id", "text", { isNullable: true }),
    column("created_at", "integer"),
    column("updated_at", "integer"),
  ]),
];

export const STORAGE_INDEXES: IndexInfo[] = [
  {
    name: "ux_messages_id",
    table: "messages",
    columns: ["id"],
    unique: true,
    kind: "btree",
  },
  {
    name: "ix_messages_account_thread",
    table: "messages",
    columns: ["account_id", "thread_id"],
    kind: "btree",
  },
  {
    name: "ix_messages_account_message_id",
    table: "messages",
    columns: ["account_id", "message_id"],
    kind: "btree",
  },
  {
    name: "ix_messages_account_content_hash",
    table: "messages",
    columns: ["account_id", "content_hash"],
    kind: "btree",
  },
  {
    name: "ux_locations_uid",
    table: "message_locations",
    columns: ["account_id", "folder_id", "uid", "uidvalidity"],
    unique: true,
    kind: "btree",
  },
  {
    name: "ix_locations_message",
    table: "message_locations",
    columns: ["message_id"],
    kind: "btree",
  },
  {
    // `internaldate DESC, uid DESC` in the concrete DDL; IndexInfo carries the
    // columns and their order, not sort direction.
    name: "ix_locations_folder_date",
    table: "message_locations",
    columns: ["account_id", "folder_id", "internaldate", "uid"],
    kind: "btree",
  },
  {
    name: "ix_threads_account_last",
    table: "threads",
    columns: ["account_id", "last_date"],
    kind: "btree",
  },
  {
    name: "ux_folders_account_path",
    table: "folders",
    columns: ["account_id", "path"],
    unique: true,
    kind: "btree",
  },
  {
    // External-content FTS on `messages(subject, fromaddr, body_text)`.
    name: "messages_fts",
    table: "messages",
    columns: ["subject", "fromaddr", "body_text"],
    unique: false,
    kind: "fts",
  },
];

export const STORAGE_SCHEMA: SchemaInfo = {
  tables: STORAGE_TABLES,
  indexes: STORAGE_INDEXES,
};
