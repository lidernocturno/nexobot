import { NextResponse } from "next/server";
import { listCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ products: listCatalog() });
}
