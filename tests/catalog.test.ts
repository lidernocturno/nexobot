import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "nexobot-test-"));
process.env.NEXOBOT_DATA_DIR = temp;

test("catalog is seeded from SQL and retrieval returns evidence ids", async () => {
  const { listCatalog, retrieveCatalog } = await import("../lib/catalog");
  const catalog = listCatalog() as Array<{ id: string }>;
  assert.equal(catalog.filter((item) => item.id.startsWith("content-")).length, 10);
  const { getDb } = await import("../lib/db");
  const db = getDb();
  assert.equal((db.prepare("SELECT count(*) count FROM content_guardrails").get() as { count: number }).count, 11);
  assert.equal((db.prepare("SELECT count(*) count FROM adversarial_content_tests").get() as { count: number }).count, 25);
  const sources = retrieveCatalog("ventas fuera de horario");
  assert.ok(sources.length > 0);
  assert.ok(sources.every((source) => source.id.length > 0));
});

test("persistent limiter survives repeated calls", async () => {
  const { checkPersistentRateLimit } = await import("../lib/db");
  assert.equal(checkPersistentRateLimit("test", 2, 60_000).allowed, true);
  assert.equal(checkPersistentRateLimit("test", 2, 60_000).allowed, true);
  assert.equal(checkPersistentRateLimit("test", 2, 60_000).allowed, false);
});
