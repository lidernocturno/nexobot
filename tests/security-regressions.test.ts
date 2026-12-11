import assert from "node:assert/strict";
import test from "node:test";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "nexobot-security-test-"));
process.env.NEXOBOT_DATA_DIR = temp;

async function conversation(id: string) {
  const { getDb } = await import("../lib/db");
  const now = new Date().toISOString();
  getDb().prepare(
    "INSERT INTO conversations (id,token_hash,catalog_version_id,created_at,updated_at) VALUES (?,?,?,?,?)"
  ).run(id, `hash-${id}`, "catalog-v1", now, now);
}

test("rate limits use trusted resource scope rather than forwarded headers", async () => {
  const { limitChat, limitLead, limitSessionCreation } = await import("../lib/rate-limit");
  const sessionA = crypto.randomUUID();
  const sessionB = crypto.randomUUID();
  for (let i = 0; i < 12; i++) assert.equal(limitChat(sessionA).allowed, true);
  assert.equal(limitChat(sessionA).allowed, false);
  assert.equal(limitChat(sessionB).allowed, true);
  for (let i = 0; i < 5; i++) assert.equal(limitLead(sessionA).allowed, true);
  assert.equal(limitLead(sessionA).allowed, false);
  for (let i = 0; i < 30; i++) assert.equal(limitSessionCreation().allowed, true);
  assert.equal(limitSessionCreation().allowed, false);
});

test("lead idempotency is isolated by conversation", async () => {
  const { getDb } = await import("../lib/db");
  const db = getDb();
  const sessionA = crypto.randomUUID();
  const sessionB = crypto.randomUUID();
  await conversation(sessionA);
  await conversation(sessionB);
  const key = crypto.randomUUID();
  const insert = db.prepare(
    "INSERT INTO leads (id,idempotency_key,conversation_id,need_summary,consent,created_at) VALUES (?,?,?,?,1,?)"
  );
  insert.run("lead-a", key, sessionA, "Necesidad A", new Date().toISOString());
  insert.run("lead-b", key, sessionB, "Necesidad B", new Date().toISOString());
  assert.equal(
    (db.prepare("SELECT count(*) count FROM leads WHERE idempotency_key=?").get(key) as { count: number }).count,
    2
  );
  assert.throws(() =>
    insert.run("lead-c", key, sessionA, "Duplicado", new Date().toISOString())
  );
});

test("failed chat attempt can reuse its user message and later replay", async () => {
  const { findChatAttempt, getDb } = await import("../lib/db");
  const db = getDb();
  const sessionId = crypto.randomUUID();
  const clientMessageId = crypto.randomUUID();
  await conversation(sessionId);
  db.prepare(
    "INSERT INTO messages (id,conversation_id,client_message_id,role,content,created_at) VALUES (?,?,?,?,?,?)"
  ).run("msg-user", sessionId, clientMessageId, "user", "Necesito precios", new Date().toISOString());

  const retry = findChatAttempt(sessionId, clientMessageId);
  assert.equal(retry?.userId, "msg-user");
  assert.equal(retry?.assistantId, null);

  db.prepare(
    "INSERT INTO messages (id,conversation_id,response_to,role,content,source_ids,created_at) VALUES (?,?,?,?,?,?,?)"
  ).run("msg-assistant", sessionId, "msg-user", "assistant", "Desde $59 USD", "[\"plan-support\"]", new Date().toISOString());
  const replay = findChatAttempt(sessionId, clientMessageId);
  assert.equal(replay?.assistantId, "msg-assistant");
  assert.equal(replay?.assistantContent, "Desde $59 USD");
});
