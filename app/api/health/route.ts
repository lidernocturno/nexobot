import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({
    status: "ok",
    build: {
      commit: process.env.NEXOBOT_BUILD_COMMIT || "unknown",
      version: process.env.NEXOBOT_BUILD_VERSION || "unknown",
    },
  });
}
