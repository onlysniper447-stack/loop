import { NextRequest, NextResponse } from "next/server";
import { storeGet } from "@/lib/blobStore";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[a-f0-9]{32}$/.test(id)) {
    return NextResponse.json({ error: "bad id" }, { status: 400 });
  }
  const doc = await storeGet("ciphertext", id);
  if (!doc) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(doc);
}
