import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { audit } from "./audit.server";
import { db } from "./db.server";
import { AppError, forbidden, guard, notFound } from "./errors.server";
import { deleteFile } from "./storage.server";
import { requireUser } from "./session.server";
import { documentLinkSignature } from "./security.server";
import { v } from "./validate.server";

/** Returns a short-lived, user-bound link. The download route re-checks the session and ownership too. */
export const getDocumentLinkFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ id: z.uuid() })))
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser("pilgrim", "admin");
      const { rows } = await db.query<{ user_id: string; booking_id: string }>("select user_id, booking_id from documents where id = $1", [data.id]);
      const doc = rows[0];
      if (!doc) throw notFound("Document");
      if (user.role === "pilgrim" && doc.user_id !== user.id) throw forbidden();
      const exp = Math.floor(Date.now() / 1000) + 300; // 5 minutes
      if (user.role === "admin") await audit(user, "document.view", "document", data.id, { booking: doc.booking_id });
      return { url: `/api/documents/${data.id}?exp=${exp}&sig=${documentLinkSignature(data.id, user.id, exp)}` };
    }),
  );

export const deleteDocumentFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ id: z.uuid() })))
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser("pilgrim");
      const { rows } = await db.query<{ status: string; storage_path: string }>("select status, storage_path from documents where id = $1 and user_id = $2", [data.id, user.id]);
      if (!rows[0]) throw forbidden();
      if (rows[0].status === "approved") throw new AppError("Approved documents cannot be removed. Please contact support.", 409);
      await db.query("delete from documents where id = $1", [data.id]);
      await deleteFile(rows[0].storage_path);
      await audit(user, "document.delete", "document", data.id);
      return { ok: true as const };
    }),
  );
