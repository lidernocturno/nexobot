import { NextRequest, NextResponse } from "next/server";
import { authorizeConversation } from "@/lib/session";
import { getDb } from "@/lib/db";
import { newId } from "@/lib/chat-engine";
import { limitLead } from "@/lib/rate-limit";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }
  const sessionId = clean(body.sessionId, 64);
  const idempotencyKey = clean(body.idempotencyKey, 64);
  const needSummary = clean(body.needSummary, 500);
  if (
    !UUID.test(sessionId) ||
    !UUID.test(idempotencyKey) ||
    body.consent !== true ||
    !needSummary ||
    !(await authorizeConversation(sessionId))
  ) {
    return NextResponse.json(
      { error: "Faltan consentimiento o datos válidos." },
      { status: 400 }
    );
  }
  const db = getDb();
  const existing = db
    .prepare("SELECT id,status FROM leads WHERE conversation_id=? AND idempotency_key=?")
    .get(sessionId, idempotencyKey) as { id: string; status: string } | undefined;
  if (existing) return NextResponse.json(existing);
  const rate = limitLead(sessionId);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Hay varios intentos. Espera antes de enviar otro contacto." },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000))),
        },
      }
    );
  }
  const lead = { id: newId("lead"), status: "new" };
  db.prepare(
    "INSERT INTO leads (id,idempotency_key,conversation_id,name,company,contact,need_summary,consent,created_at) VALUES (?,?,?,?,?,?,?,?,?)"
  ).run(
    lead.id,
    idempotencyKey,
    sessionId,
    clean(body.name, 120) || null,
    clean(body.company, 160) || null,
    clean(body.contact, 200) || null,
    needSummary,
    1,
    new Date().toISOString()
  );
  return NextResponse.json(lead, { status: 201 });
}
