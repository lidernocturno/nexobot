import assert from "node:assert/strict";
import test from "node:test";
import Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "nexobot-migration-test-"));
process.env.NEXOBOT_DATA_DIR = temp;
const legacy = new Database(path.join(temp, "nexobot.db"));
legacy.exec(`CREATE TABLE leads (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT UNIQUE NOT NULL,
  conversation_id TEXT NOT NULL,
  name TEXT, company TEXT, contact TEXT,
  need_summary TEXT NOT NULL,
  consent INTEGER NOT NULL CHECK(consent = 1),
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL
)`);
legacy.close();

test("legacy global lead idempotency migrates to conversation scope", async () => {
  const { getDb } = await import("../lib/db");
  const db = getDb();
  const definition = db.prepare(
    "SELECT sql FROM sqlite_master WHERE type=\x27table\x27 AND name=\x27leads\x27"
  ).get() as { sql: string };
  assert.doesNotMatch(definition.sql, /idempotency_key TEXT UNIQUE NOT NULL/);
  assert.match(definition.sql, /UNIQUE\s*\(conversation_id, idempotency_key\)/);
  assert.ok(db.prepare("SELECT 1 FROM schema_migrations WHERE id=?").get("leads-idempotency-v2"));
});
