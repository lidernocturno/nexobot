import { NextRequest, NextResponse } from "next/server";
import { createEventFactory, encodeChatEvent } from "@/lib/chat-contract";
import { createChatEngine, newId } from "@/lib/chat-engine";
import { findChatAttempt, getDb } from "@/lib/db";
import { limitChat } from "@/lib/rate-limit";
import { authorizeConversation } from "@/lib/session";

export const dynamic = "force-dynamic";
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;


export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await params;
  if (!UUID.test(sessionId) || !(await authorizeConversation(sessionId))) {
    return NextResponse.json(
      { error: "Conversación no disponible." },
      { status: 404 }
    );
  }
  let body: { message?: unknown; clientMessageId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const clientMessageId =
    typeof body.clientMessageId === "string" ? body.clientMessageId : "";
  if (!message || message.length > 1000 || !UUID.test(clientMessageId)) {
    return NextResponse.json(
      { error: "Mensaje o identificador inválido." },
      { status: 400 }
    );
  }
  const rate = limitChat(sessionId);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Enviaste varios mensajes. Espera un momento e inténtalo de nuevo." },
      {
        status: 429,
        headers: {
          "Retry-After": String(
            Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000))
          ),
        },
      }
    );
  }

  const db = getDb();
  const attempt = findChatAttempt(sessionId, clientMessageId);
  if (attempt && attempt.userContent !== message) {
    return NextResponse.json(
      { error: "El identificador ya corresponde a otro mensaje." },
      { status: 409 }
    );
  }
  const prior = attempt?.assistantId
    ? {
        id: attempt.assistantId,
        content: attempt.assistantContent || "",
        source_ids: attempt.sourceIds || "[]",
      }
    : undefined;
  const messageId = prior?.id || newId("msg");
  const event = createEventFactory(messageId);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const startedAt = performance.now();
      try {
        if (prior) {
          controller.enqueue(
            encodeChatEvent(event({ type: "message_start", model: "replay" }))
          );
          controller.enqueue(
            encodeChatEvent(
              event({ type: "text_delta", text: prior.content })
            )
          );
          controller.enqueue(
            encodeChatEvent(
              event({
                type: "message_end",
                text: prior.content,
                sourceIds: JSON.parse(prior.source_ids),
                model: "replay",
                provider: "replay",
                fallbackUsed: false,
                latencyMs: Math.round(performance.now() - startedAt),
              })
            )
          );
          controller.close();
          return;
        }
        const userId = attempt?.userId || newId("msg");
        const history = db
          .prepare(
            "SELECT role,content FROM messages WHERE conversation_id=? AND id<>? ORDER BY created_at DESC LIMIT 8"
          )
          .all(sessionId, userId)
          .reverse() as Array<{
          role: "user" | "assistant";
          content: string;
        }>;
        if (!attempt) {
          db.prepare(
            "INSERT INTO messages (id,conversation_id,client_message_id,role,content,created_at) VALUES (?,?,?,?,?,?)"
          ).run(
            userId,
            sessionId,
            clientMessageId,
            "user",
            message,
            new Date().toISOString()
          );
        }
        const engine = await createChatEngine(message, history);
        controller.enqueue(
          encodeChatEvent(
            event({ type: "message_start", model: engine.model })
          )
        );
        let full = "";
        for await (const delta of engine.deltas) {
          full += delta.text;
          controller.enqueue(
            encodeChatEvent(event({ type: "text_delta", text: delta.text }))
          );
        }
        db.prepare(
          "INSERT INTO messages (id,conversation_id,response_to,role,content,source_ids,created_at) VALUES (?,?,?,?,?,?,?)"
        ).run(
          messageId,
          sessionId,
          userId,
          "assistant",
          full,
          JSON.stringify(engine.sourceIds),
          new Date().toISOString()
        );
        db.prepare("UPDATE conversations SET updated_at=? WHERE id=?").run(
          new Date().toISOString(),
          sessionId
        );
        controller.enqueue(
          encodeChatEvent(
            event({
              type: "message_end",
              text: full,
              sourceIds: engine.sourceIds,
              model: engine.model,
              provider: engine.provider,
              fallbackUsed: engine.fallbackUsed,
              latencyMs: Math.round(performance.now() - startedAt),
            })
          )
        );
        controller.close();
      } catch (error) {
        console.error(
          "Chat stream failed",
          error instanceof Error ? error.message : "unknown"
        );
        controller.enqueue(
          encodeChatEvent(
            event({
              type: "error",
              code: "CHAT_UNAVAILABLE",
              recoverable: true,
            })
          )
        );
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      "X-RateLimit-Remaining": String(rate.remaining),
    },
  });
}
