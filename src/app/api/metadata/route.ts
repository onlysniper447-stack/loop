import { randomBytes } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
const ROOT = path.join(process.cwd(), "data", "metadata");

export async function POST(req: NextRequest) {
  await fs.mkdir(ROOT, { recursive: true });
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
    filename: body?.filename ?? null,
    bytes: body?.bytes ?? null,
    createdAt: new Date().toISOString(),
  };
  await fs.writeFile(path.join(ROOT, `${id}.json`), JSON.stringify(doc), { mode: 0o600 });
  return NextResponse.json({ id, uri: `/api/metadata/${id}` });
}
