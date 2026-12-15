import { randomUUID } from "node:crypto";

import { createFileRoute } from "@tanstack/react-router";

import { audit } from "../server/audit.server";
import { db } from "../server/db.server";
import { notifyAdmins } from "../server/notify.server";
import { getSessionUser } from "../server/session.server";
import { putFile, sniffMime } from "../server/storage.server";
import { DOCUMENT_TYPES, MAX_UPLOAD_BYTES } from "../lib/booking-rules";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export const Route = createFileRoute("/api/documents/upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const origin = request.headers.get("origin");
          if (origin && new URL(origin).host !== new URL(request.url).host) return json({ error: "Cross-site request blocked." }, 403);
          const user = await getSessionUser();
          if (!user) return json({ error: "Please sign in to continue." }, 401);
          if (user.role !== "pilgrim") return json({ error: "Only pilgrims upload documents here." }, 403);
          if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 100_000) return json({ error: "File is too large (max 5 MB)." }, 413);

          const form = await request.formData();
          const file = form.get("file");
          const bookingId = String(form.get("bookingId") ?? "");
          const memberId = String(form.get("memberId") ?? "") || null;
          const type = String(form.get("type") ?? "");
          if (!(file instanceof File)) return json({ error: "Choose a file to upload." }, 400);
          if (!DOCUMENT_TYPES.some(([key]) => key === type)) return json({ error: "Choose a document type." }, 400);
          if (!/^[0-9a-f-]{36}$/i.test(bookingId)) return json({ error: "Missing booking." }, 400);
          if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) return json({ error: "File must be between 1 byte and 5 MB." }, 413);

          const booking = await db.query<{ reference: string; status: string }>("select reference, status from bookings where id = $1 and user_id = $2", [bookingId, user.id]);
          if (!booking.rows[0]) return json({ error: "Booking not found." }, 404);
          if (["cancelled", "rejected"].includes(booking.rows[0].status)) return json({ error: "This booking is closed." }, 409);
          if (memberId) {
            const member = await db.query("select 1 from booking_members where id = $1 and booking_id = $2", [memberId, bookingId]);
            if (!member.rows[0]) return json({ error: "Traveller not found on this booking." }, 404);
          }
          const count = await db.query<{ n: number }>("select count(*)::int as n from documents where booking_id = $1", [bookingId]);
          if (count.rows[0]!.n >= 40) return json({ error: "Document limit reached for this booking." }, 429);

          const bytes = Buffer.from(await file.arrayBuffer());
          const sniffed = sniffMime(bytes); // never trust the browser's content-type
          if (!sniffed) return json({ error: "Only PDF, JPG, PNG or WebP files are allowed." }, 415);

          const key = `${bookingId}/${randomUUID()}.${sniffed.ext}`;
          await putFile(key, bytes, sniffed.mime);
          const safeName = file.name.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || `document.${sniffed.ext}`;
          const { rows } = await db.query<{ id: string }>(
            `insert into documents (booking_id, member_id, user_id, type, original_name, mime_type, size_bytes, storage_path)
             values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
            [bookingId, memberId, user.id, type, safeName, sniffed.mime, bytes.length, key],
          );
          await audit(user, "document.upload", "document", rows[0]!.id, { type, booking: booking.rows[0].reference });
          await notifyAdmins("Document uploaded for review", `${booking.rows[0].reference} · ${type}`, "/admin/documents");
          return json({ ok: true, id: rows[0]!.id });
        } catch (error) {
          console.error("[upload]", error);
          return json({ error: "Upload failed. Please try again." }, 500);
        }
      },
    },
  },
});
