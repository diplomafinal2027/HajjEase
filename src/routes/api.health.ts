import { createFileRoute } from "@tanstack/react-router";

import { db } from "../server/db.server";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        try {
          await db.query("select 1");
          return Response.json({ status: "ok", database: "up" });
        } catch {
          return Response.json({ status: "degraded", database: "down" }, { status: 503 });
        }
      },
    },
  },
});
