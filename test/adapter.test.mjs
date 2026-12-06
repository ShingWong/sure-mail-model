import { test } from "node:test";
import assert from "node:assert/strict";

import { adaptRawMessage, decodeHex } from "../dist/index.js";

const hex = (value) => Buffer.from(value, "utf8").toString("hex");

function multipartRaw() {
  return {
    headers: [
      { name: "From", value: "Alice <alice@example.com>" },
      { name: "To", value: "Bob <bob@example.com>" },
      { name: "Subject", value: "Hello" },
      { name: "Message-ID", value: "<m-1@example.com>" },
      { name: "Date", value: "Fri, 16 Oct 2026 12:00:00 +0000" },
      { name: "X-Duplicate", value: "first" },
      { name: "X-Duplicate", value: "second" },
    ],
    subject: "Hello",
    from: [{ name: "Alice", address: "alice@example.com" }],
    to: [{ name: "Bob", address: "bob@example.com" }],
    cc: [],
    bcc: [],
    replyTo: [],
    messageId: "m-1@example.com",
    inReplyTo: null,
    references: [],
    parts: [
      {
        path: "",
        contentType: "multipart/alternative",
        charset: null,
        disposition: null,
        filename: null,
        contentId: null,
        isAttachment: false,
        isMultipart: true,
        depth: 0,
      },
      {
        path: "0",
        contentType: "text/plain",
        charset: "utf-8",
        disposition: null,
        filename: null,
        contentId: null,
        isAttachment: false,
        isMultipart: false,
        depth: 1,
      },
      {
        path: "1",
        contentType: "text/html",
        charset: "utf-8",
        disposition: null,
        filename: null,
        contentId: null,
        isAttachment: false,
        isMultipart: false,
        depth: 1,
      },
      {
        path: "2",
        contentType: "application/pdf",
        charset: null,
        disposition: "attachment",
        filename: "invoice.pdf",
        contentId: null,
        isAttachment: true,
        isMultipart: false,
        depth: 1,
      },
    ],
    bodies: [
      { path: "0", hex: hex("plain body") },
      { path: "1", hex: hex("<p>html body</p>") },
    ],
    attachments: [
      {
        path: "2",
        filename: "invoice.pdf",
        contentType: "application/pdf",
        disposition: "attachment",
        contentId: null,
        size: 10,
      },
    ],
  };
}

test("adaptRawMessage maps text, html and attachments", () => {
  const record = adaptRawMessage(multipartRaw(), {
    accountId: "acct",
    createdAt: 123,
    size: 100,
    raw: "raw",
  });

  assert.equal(record.id, "acct:m-1@example.com");
  assert.equal(record.identityKind, "message-id");
  assert.equal(record.threadId, "acct:m-1@example.com");
  assert.equal(record.subject, "Hello");
  assert.equal(record.text, "plain body");
  assert.equal(record.html, "<p>html body</p>");
  assert.equal(record.date, Date.parse("Fri, 16 Oct 2026 12:00:00 +0000"));
  assert.equal(record.size, 100);
  assert.equal(record.createdAt, 123);
  assert.deepEqual(record.from, { name: "Alice", address: "alice@example.com" });
  assert.deepEqual(record.to, [{ name: "Bob", address: "bob@example.com" }]);
  assert.equal(record.attachments.length, 1);
  assert.equal(record.attachments[0].filename, "invoice.pdf");
  assert.equal(record.attachments[0].size, 10);
  assert.deepEqual(record.headers["from"], ["Alice <alice@example.com>"]);
  assert.deepEqual(record.headers["x-duplicate"], ["first", "second"]);
});

test("adaptRawMessage falls back to the mailbox location for identity", () => {
  const raw = multipartRaw();
  raw.messageId = null;
  raw.headers = [];
  const record = adaptRawMessage(raw, {
    accountId: "acct",
    createdAt: 0,
    location: { folder: "inbox", uidvalidity: 7, uid: 42 },
  });

  assert.equal(record.id, "acct:location:inbox:7:42");
  assert.equal(record.identityKind, "location");
  assert.equal(record.threadId, "acct:acct:location:inbox:7:42");
  assert.equal(record.messageId, null);
});

test("unknown charsets fall back to one character per byte", () => {
  const raw = multipartRaw();
  raw.parts[1].charset = "x-not-a-charset";
  raw.bodies[0].hex = "4869";
  const record = adaptRawMessage(raw, { accountId: "acct", createdAt: 0 });
  assert.equal(record.text, "Hi");
});

test("decodeHex rejects malformed input", () => {
  assert.deepEqual([...decodeHex("4869")], [0x48, 0x69]);
  assert.throws(() => decodeHex("abc"), /even-length/);
  assert.throws(() => decodeHex("zz"), /hex/);
});
