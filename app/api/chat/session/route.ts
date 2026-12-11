import { NextResponse } from "next/server";
import { createConversation } from "@/lib/session";
import { limitSessionCreation } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST() {
  const rate = limitSessionCreation();
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Hay muchas solicitudes. Espera un momento e inténtalo de nuevo." },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000))),
        },
      }
    );
  }
  return NextResponse.json(await createConversation(), { status: 201 });
}
