import { NextResponse } from "next/server";
import { allProviderStatus } from "@/lib/music/status";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET() {
  return NextResponse.json(
    { providers: await allProviderStatus() },
    { headers },
  );
}
