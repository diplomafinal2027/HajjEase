import { createFileRoute } from "@tanstack/react-router";

import { db } from "../server/db.server";
import { documentLinkSignature, safeEqualHex } from "../server/security.server";
import { getSessionUser } from "../server/session.server";
import { getFile } from "../server/storage.server";

const deny = (status: number, message: string) => new Response(message, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/documents/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const url = new URL(request.url);
        const exp = Number(url.searchParams.get("exp"));
        const sig = url.searchParams.get("sig") ?? "";
        if (!/^[0-9a-f-]{36}$/i.test(params.id) || !Number.isFinite(exp) || exp < Date.now() / 1000) return deny(403, "This link has expired.");

        const user = await getSessionUser();
        if (!user) return deny(401, "Please sign in.");
        if (!safeEqualHex(documentLinkSignature(params.id, user.id, exp), sig)) return deny(403, "Invalid link.");

        const { rows } = await db.query<{ user_id: string; storage_path: string; mime_type: string; original_name: string }>(
          "select user_id, storage_path, mime_type, original_name from documents where id = $1", [params.id],
        );
        const doc = rows[0];
        if (!doc) return deny(404, "Not found.");
        if (user.role !== "admin" && doc.user_id !== user.id) return deny(403, "Forbidden.");

        try {
          const bytes = await getFile(doc.storage_path);
          return new Response(new Uint8Array(bytes), {
            headers: {
              "content-type": doc.mime_type,
              "content-disposition": `inline; filename="${doc.original_name.replace(/"/g, "")}"`,
              "cache-control": "private, no-store",
              "x-content-type-options": "nosniff",
              "content-security-policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
            },
          });
        } catch (error) {
          console.error("[document download]", error);
          return deny(404, "File is not available.");
        }
      },
    },
  },
});
