import { createFileRoute } from "@tanstack/react-router";

import { db } from "../server/db.server";
import { finalizePayment, failPayment, verifyWebhookSignature } from "../server/payments.server";

type RazorpayEvent = {
  event: string;
  payload?: { payment?: { entity?: { id: string; order_id?: string; amount?: number; method?: string; error_description?: string } } };
};

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/**
 * Razorpay webhook. Security: HMAC signature over the RAW body; duplicate deliveries are
 * ignored using the unique x-razorpay-event-id; amounts are cross-checked with our own records.
 */
export const Route = createFileRoute("/api/razorpay/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        const signature = request.headers.get("x-razorpay-signature") ?? "";
        if (!verifyWebhookSignature(raw, signature)) return reply(400, { error: "invalid signature" });

        let event: RazorpayEvent;
        try {
          event = JSON.parse(raw) as RazorpayEvent;
        } catch {
          return reply(400, { error: "invalid payload" });
        }
        const eventId = request.headers.get("x-razorpay-event-id") ?? `${event.event}:${event.payload?.payment?.entity?.id ?? raw.length}`;
        const inserted = await db.query(
          "insert into payment_events (event_id, type, payload) values ($1,$2,$3::jsonb) on conflict (event_id) do nothing returning id",
          [eventId, event.event, raw],
        );
        if (inserted.rowCount === 0) return reply(200, { ok: true, duplicate: true });

        try {
          const payment = event.payload?.payment?.entity;
          if (payment?.order_id) {
            if (event.event === "payment.captured" || event.event === "order.paid") {
              await finalizePayment({ orderId: payment.order_id, paymentId: payment.id, method: payment.method ?? null, ...(payment.amount !== undefined && { amountMinor: payment.amount }) });
            } else if (event.event === "payment.failed") {
              await failPayment(payment.order_id, payment.error_description ?? "Payment failed");
            }
          }
          return reply(200, { ok: true });
        } catch (error) {
          console.error("[razorpay webhook]", error);
          // Allow Razorpay to retry: forget the event id so the retry is processed.
          await db.query("delete from payment_events where event_id = $1", [eventId]);
          return reply(500, { error: "processing failed" });
        }
      },
    },
  },
});
