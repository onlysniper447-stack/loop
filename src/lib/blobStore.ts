import { promises as fs } from "fs";
import path from "path";

/**
 * Vercel serverless has a read-only app dir; /tmp is writable per-instance.
 * Keep a process-global memory mirror so warm instances still serve GETs.
 */
type Bucket = "metadata" | "ciphertext" | "cards";

declare global {
  var __loopBlobStore: Map<string, string> | undefined;
}

function mem(): Map<string, string> {
  if (!globalThis.__loopBlobStore) globalThis.__loopBlobStore = new Map();
  return globalThis.__loopBlobStore;
}

function root(bucket: Bucket): string {
  return path.join("/tmp", "loop", bucket);
}

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function assertSafeId(id: string): void {
  if (!SAFE_ID_RE.test(id)) {
    throw new Error("Invalid blob id");
  }
}

function keyOf(bucket: Bucket, id: string): string {
  return `${bucket}:${id}`;
}

export async function storePut(bucket: Bucket, id: string, value: unknown): Promise<void> {
  assertSafeId(id);
  const text = JSON.stringify(value);
  mem().set(keyOf(bucket, id), text);
  const dir = root(bucket);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, `${id}.json`), text, { mode: 0o600 });
}

export async function storeGet(bucket: Bucket, id: string): Promise<unknown | null> {
  assertSafeId(id);
  const k = keyOf(bucket, id);
  const hit = mem().get(k);
  if (hit) return JSON.parse(hit);
  try {
    const text = await fs.readFile(path.join(root(bucket), `${id}.json`), "utf8");
    mem().set(k, text);
    return JSON.parse(text);
  } catch {
    return null;
  }
}
