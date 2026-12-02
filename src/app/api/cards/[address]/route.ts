import { NextRequest, NextResponse } from "next/server";
import { storeGet } from "@/lib/blobStore";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ address: string }> }) {
  const { address: raw } = await ctx.params;
  const address = decodeURIComponent(raw).toLowerCase();
  const key = address.replace(/[^a-z0-9]/g, "_");
  const doc = await storeGet("cards", key);
  if (!doc) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(doc);
}
