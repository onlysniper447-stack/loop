import { NextRequest, NextResponse } from "next/server";
import { storePut } from "@/lib/blobStore";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const address = String(body?.address ?? "").toLowerCase();
    const card = body?.card;
    const sealPublic = body?.sealPublic;
    if (!/^(0x[a-f0-9]{40}|qor1[a-z0-9]{30,90})$/.test(address)) {
      return NextResponse.json({ error: "address required" }, { status: 400 });
    }
    if (!card || !sealPublic?.mlkemPublicKey || !sealPublic?.x25519PublicKey) {
      return NextResponse.json({ error: "card + sealPublic required" }, { status: 400 });
    }
    if (JSON.stringify({ card, sealPublic }).length > 32_768) {
      return NextResponse.json({ error: "card payload too large" }, { status: 413 });
    }
    const key = address.replace(/[^a-z0-9]/g, "_");
    const doc = {
      address,
      card,
      sealPublic,
      bech32: body?.bech32,
      // ML-DSA-87 public key (hex). 2592 bytes → 5184 hex chars.
      pqPublicKey:
        typeof body?.pqPublicKey === "string" && /^(0x)?[0-9a-fA-F]{5184}$/.test(body.pqPublicKey)
          ? body.pqPublicKey
          : undefined,
      updatedAt: new Date().toISOString(),
    };
    await storePut("cards", key, doc);
    return NextResponse.json({ ok: true, uri: `/api/cards/${encodeURIComponent(address)}` });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
