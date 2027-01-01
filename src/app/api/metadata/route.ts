import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { storePut } from "@/lib/blobStore";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const title = String(body?.title ?? "").trim();
    const description = String(body?.description ?? "").trim();
    const preview = String(body?.preview ?? "").trim();
    if (!title || title.length > 120) {
      return NextResponse.json({ error: "title required (≤120)" }, { status: 400 });
    }
    if (description.length > 4000 || preview.length > 8000) {
      return NextResponse.json({ error: "description/preview too long" }, { status: 400 });
    }
    const id = randomBytes(12).toString("hex");
    const doc = {
      id,
      title,
      description,
      preview,
      filename:
        typeof body?.filename === "string" && body.filename.length <= 255
          ? body.filename
          : null,
      bytes:
        typeof body?.bytes === "number" && Number.isInteger(body.bytes) && body.bytes >= 0
          ? body.bytes
          : null,
      createdAt: new Date().toISOString(),
    };
    await storePut("metadata", id, doc);
    return NextResponse.json({ id, uri: `/api/metadata/${id}` });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
