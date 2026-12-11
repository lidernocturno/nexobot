import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export function GET() {
  const industries = getDb()
    .prepare(
      "SELECT id,slug,name,problem,outcome FROM industries ORDER BY name"
    )
    .all();
  return NextResponse.json({ industries });
}
