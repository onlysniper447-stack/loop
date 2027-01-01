import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { storePut } from "@/lib/blobStore";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const envelopeText = body?.envelopeText;
    const meta = body?.meta ?? {};
    if (typeof meta !== "object" || meta === null || Array.isArray(meta)) {
      return NextResponse.json({ error: "meta must be an object" }, { status: 400 });
    }
    if (JSON.stringify(meta).length > 16_384) {
      return NextResponse.json({ error: "meta too large" }, { status: 413 });
    }
    if (typeof envelopeText !== "string" || !envelopeText.startsWith("qoreseal:")) {
      return NextResponse.json({ error: "envelopeText must be a qoreseal: envelope" }, { status: 400 });
    }
    if (envelopeText.length > 2_000_000) {
      return NextResponse.json({ error: "envelope too large" }, { status: 413 });
    }
    const id = randomBytes(16).toString("hex");
    const doc = { id, envelopeText, meta, createdAt: new Date().toISOString() };
    await storePut("ciphertext", id, doc);
    return NextResponse.json({ id, pointer: `/api/ciphertext/${id}` });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
