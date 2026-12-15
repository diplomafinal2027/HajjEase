import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { env } from "./env.server";

/**
 * Private file storage for sensitive documents. Files are never served from a public folder:
 * they are only returned by an authorised, signed, short-lived route (see api.documents.$id).
 * Uses Supabase Storage (private bucket) when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set,
 * otherwise the local disk folder STORAGE_DIR (fine for a single server / VPS; use Supabase
 * Storage on serverless hosts such as Vercel where the disk is ephemeral).
 */
const supabaseEnabled = () => Boolean(env.supabaseUrl && env.supabaseServiceKey);

const supabaseHeaders = (extra: Record<string, string> = {}) => ({
  Authorization: `Bearer ${env.supabaseServiceKey}`,
  apikey: env.supabaseServiceKey!,
  ...extra,
});
const objectUrl = (key: string) =>
  `${env.supabaseUrl}/storage/v1/object/${env.supabaseBucket}/${key.split("/").map(encodeURIComponent).join("/")}`;

function localPath(key: string) {
  const root = path.resolve(env.storageDir);
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage key");
  return full;
}

export async function putFile(key: string, data: Buffer, mime: string) {
  if (supabaseEnabled()) {
    const response = await fetch(objectUrl(key), {
      method: "POST",
      headers: supabaseHeaders({ "Content-Type": mime, "x-upsert": "false" }),
      body: new Uint8Array(data),
    });
    if (!response.ok) throw new Error(`Storage upload failed: ${response.status}`);
    return;
  }
  const full = localPath(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data, { flag: "wx" });
}

export async function getFile(key: string): Promise<Buffer> {
  if (supabaseEnabled()) {
    const response = await fetch(objectUrl(key), { headers: supabaseHeaders() });
    if (!response.ok) throw new Error(`Storage download failed: ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  }
  return readFile(localPath(key));
}

export async function deleteFile(key: string) {
  if (supabaseEnabled()) {
    await fetch(objectUrl(key), { method: "DELETE", headers: supabaseHeaders() }).catch(() => undefined);
    return;
  }
  await rm(localPath(key), { force: true });
}

/** Check the real file signature (magic bytes) instead of trusting the browser-reported type. */
export function sniffMime(buffer: Buffer): { mime: string; ext: string } | null {
  if (buffer.subarray(0, 5).toString("latin1") === "%PDF-") return { mime: "application/pdf", ext: "pdf" };
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: "image/png", ext: "png" };
  if (buffer.subarray(0, 4).toString("latin1") === "RIFF" && buffer.subarray(8, 12).toString("latin1") === "WEBP") return { mime: "image/webp", ext: "webp" };
  return null;
}
