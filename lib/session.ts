import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb, hashToken } from "./db";

export const SESSION_COOKIE = "nexobot_session";

export async function createConversation() {
  const db = getDb();
  const id = crypto.randomUUID();
  const token = crypto.randomBytes(32).toString("base64url");
  const version = db
    .prepare("SELECT id FROM catalog_versions WHERE active=1")
    .get() as { id: string };
  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO conversations (id,token_hash,catalog_version_id,created_at,updated_at) VALUES (?,?,?,?,?)"
  ).run(id, hashToken(token), version.id, now, now);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 4,
  });
  return { id, catalogVersionId: version.id };
}

export async function authorizeConversation(id: string) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = getDb()
    .prepare(
      "SELECT id,catalog_version_id FROM conversations WHERE id=? AND token_hash=?"
    )
    .get(id, hashToken(token)) as
    | { id: string; catalog_version_id: string }
    | undefined;
  return row || null;
}
