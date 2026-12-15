// SPDX-License-Identifier: MIT
import { test } from "node:test";
import assert from "node:assert/strict";

import { MAIL_PORT_CONTRACT } from "../dist/index.js";

test("MailPort contract marker is exported and versioned", () => {
  assert.equal(MAIL_PORT_CONTRACT, "mail-port.v1");
});
