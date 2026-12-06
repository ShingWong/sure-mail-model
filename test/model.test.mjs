import { test } from "node:test";
import assert from "node:assert/strict";

import {
  FLAG_VOCABULARY,
  STORAGE_SCHEMA,
  addFlag,
  deriveLocationId,
  deriveMessageId,
  deriveThreadId,
  hasFlag,
  normalizeFlag,
  normalizeFlags,
  normalizeMessageId,
  normalizeReferences,
  removeFlag,
} from "../dist/index.js";

test("normalizeMessageId strips brackets, whitespace and case", () => {
  assert.equal(normalizeMessageId(" <Root-1@Example.COM> "), "root-1@example.com");
  assert.equal(normalizeMessageId("bare@example.com"), "bare@example.com");
  assert.equal(normalizeMessageId("<>"), null);
  assert.equal(normalizeMessageId("   "), null);
  assert.equal(normalizeMessageId(null), null);
});

test("normalizeReferences keeps every id in wire order", () => {
  assert.deepEqual(
    normalizeReferences("<Root@Example.com> <Orig@Example.com>"),
    ["root@example.com", "orig@example.com"],
  );
  assert.deepEqual(normalizeReferences(["<a@example.com>", "b@example.com"]), [
    "a@example.com",
    "b@example.com",
  ]);
  assert.deepEqual(normalizeReferences(null), []);
});

test("deriveMessageId uses Message-ID, then content hash, then location", () => {
  assert.deepEqual(
    deriveMessageId({ accountId: "acct", messageId: "<m-1@example.com>" }),
    { id: "acct:m-1@example.com", identityKind: "message-id" },
  );
  assert.deepEqual(
    deriveMessageId({ accountId: "acct", contentHash: "sha256-abc" }),
    { id: "acct:content:sha256-abc", identityKind: "content-hash" },
  );
  assert.deepEqual(
    deriveMessageId({
      accountId: "acct",
      location: { folder: "inbox", uidvalidity: 7, uid: 42 },
    }),
    { id: "acct:location:inbox:7:42", identityKind: "location" },
  );
  assert.throws(() => deriveMessageId({ accountId: "acct" }), /Message-ID/);
});

test("deriveLocationId is account:folder:uidvalidity:uid", () => {
  assert.equal(deriveLocationId("acct", "inbox", 7, 42), "acct:inbox:7:42");
  assert.throws(() => deriveLocationId("acct", "", 7, 42), /folderId/);
});

test("deriveThreadId prefers References, then In-Reply-To, then Message-ID", () => {
  assert.equal(
    deriveThreadId("acct", {
      references: ["<Root@Example.com>", "<Orig@Example.com>"],
      messageId: "<own@example.com>",
    }),
    "acct:root@example.com",
  );
  assert.equal(
    deriveThreadId("acct", {
      inReplyTo: "<Orig@Example.com>",
      messageId: "<own@example.com>",
    }),
    "acct:orig@example.com",
  );
  assert.equal(
    deriveThreadId("acct", { messageId: "<Own@Example.com>" }),
    "acct:own@example.com",
  );
});

test("deriveThreadId never returns an empty root", () => {
  assert.equal(
    deriveThreadId("acct", { fallbackId: "acct:location:inbox:7:42" }),
    "acct:acct:location:inbox:7:42",
  );
  assert.throws(() => deriveThreadId("acct", {}), /fallbackId/);
  assert.throws(() => deriveThreadId("  ", { messageId: "x" }), /accountId/);
});

test("flags normalize the IMAP backslash and custom keywords", () => {
  assert.equal(normalizeFlag("\\Seen"), "seen");
  assert.equal(normalizeFlag("$Forwarded"), "$forwarded");
  assert.equal(normalizeFlag("  "), null);
  assert.deepEqual(
    normalizeFlags(["\\Seen", "\\Flagged", "$Forwarded", "\\seen", null]),
    ["seen", "flagged", "$forwarded"],
  );
  assert.deepEqual(addFlag(["seen"], "\\Flagged"), ["seen", "flagged"]);
  assert.deepEqual(removeFlag(["seen", "flagged"], "\\Seen"), ["flagged"]);
  assert.equal(hasFlag(["seen"], "\\Seen"), true);
  assert.equal(hasFlag(["seen"], "flagged"), false);
  assert.deepEqual([...FLAG_VOCABULARY], ["seen", "answered", "flagged", "deleted", "draft", "recent"]);
});

test("STORAGE_SCHEMA exports the v6 tables and indexes", () => {
  const tables = new Map(STORAGE_SCHEMA.tables.map((table) => [table.tableName, table]));
  assert.deepEqual([...tables.keys()], [
    "accounts",
    "folders",
    "messages",
    "message_locations",
    "threads",
    "drafts",
  ]);

  const messages = tables.get("messages");
  assert.ok(messages);
  const messageId = messages.columns.find((column) => column.columnName === "id");
  assert.equal(messageId?.isPrimaryKey, true);
  assert.equal(messageId?.dataType, "text");
  assert.ok(messages.columns.some((column) => column.columnName === "created_at"));

  const locations = tables.get("message_locations");
  assert.ok(locations);
  assert.equal(
    locations.columns.find((column) => column.columnName === "message_id")?.foreignKey?.table,
    "messages",
  );
  assert.equal(
    locations.columns.find((column) => column.columnName === "folder_id")?.foreignKey?.table,
    "folders",
  );

  const indexes = new Map(STORAGE_SCHEMA.indexes.map((index) => [index.name, index]));
  assert.deepEqual([...indexes.keys()], [
    "ux_messages_id",
    "ix_messages_account_thread",
    "ix_messages_account_message_id",
    "ix_messages_account_content_hash",
    "ux_locations_uid",
    "ix_locations_message",
    "ix_locations_folder_date",
    "ix_threads_account_last",
    "ux_folders_account_path",
    "messages_fts",
  ]);
  assert.equal(indexes.get("ux_locations_uid")?.unique, true);
  assert.deepEqual(indexes.get("ux_locations_uid")?.columns, [
    "account_id",
    "folder_id",
    "uid",
    "uidvalidity",
  ]);
  assert.equal(indexes.get("messages_fts")?.kind, "fts");
  assert.deepEqual(indexes.get("messages_fts")?.columns, ["subject", "fromaddr", "body_text"]);
  assert.equal(indexes.get("messages_fts")?.table, "messages");
});
