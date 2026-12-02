import { randomBytes } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const ROOT = path.join(process.cwd(), "data", "ciphertext");

async function ensure() {
  await fs.mkdir(ROOT, { recursive: true });
}

export async function POST(req: NextRequest) {
  await ensure();
  const body = await req.json();
  const envelopeText = body?.envelopeText;
  const meta = body?.meta ?? {};
  if (typeof envelopeText !== "string" || !envelopeText.startsWith("qoreseal:")) {
    return NextResponse.json({ error: "envelopeText must be a qoreseal: envelope" }, { status: 400 });
  }
  if (envelopeText.length > 2_000_000) {
    return NextResponse.json({ error: "envelope too large" }, { status: 413 });
  }
  const id = randomBytes(16).toString("hex");
  const file = path.join(ROOT, `${id}.json`);
  await fs.writeFile(
    file,
    JSON.stringify({ id, envelopeText, meta, createdAt: new Date().toISOString() }),
    { mode: 0o600 },
  );
  const pointer = `/api/ciphertext/${id}`;
  return NextResponse.json({ id, pointer });
}
