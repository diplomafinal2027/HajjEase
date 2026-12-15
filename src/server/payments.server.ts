import { randomBytes } from "node:crypto";

import { db, tx } from "./db.server";
import { env, paymentMode } from "./env.server";
import { AppError } from "./errors.server";
import { emailLayout, sendEmail } from "./mailer.server";
import { notifyUser } from "./notify.server";
import { formatMoney } from "../lib/format";
import { hmac, safeEqualHex } from "./security.server";

/**
 * Payment handling.
 *  - Razorpay (live/test keys): orders are created server-side with the amount taken from OUR
 *    database, the checkout signature is verified with HMAC-SHA256, and webhooks are verified and
 *    de-duplicated by event id.
 *  - Mock gateway (development only, no keys): the same verification + finalisation code path runs,
 *    but "checkout" is a built-in test dialog. It is disabled in production unless explicitly allowed.
 * Card data never touches this application.
 */

export async function createGatewayOrder(input: { amountMinor: number; currency: string; receipt: string; notes: Record<string, string> }) {
  const mode = paymentMode();
  if (mode === "off") throw new AppError("Online payments are not configured yet. Please contact your agency.", 503, "payments_off");
  if (mode === "mock") return { mode, orderId: `order_mock_${randomBytes(8).toString("hex")}` };

  const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({ amount: input.amountMinor, currency: input.currency, receipt: input.receipt.slice(0, 40), notes: input.notes }),
  });
  const body = (await response.json().catch(() => ({}))) as { id?: string; error?: { description?: string } };
  if (!response.ok || !body.id) {
    console.error("[razorpay] order failed", response.status, body);
    throw new AppError("Could not start the payment. Please try again in a moment.", 502, "gateway_error");
  }
  return { mode, orderId: body.id };
}

const checkoutSecret = () => (paymentMode() === "razorpay" ? env.razorpayKeySecret! : env.appSecret);

/** Razorpay signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export const signCheckout = (orderId: string, paymentId: string) => hmac(checkoutSecret(), `${orderId}|${paymentId}`);

export const verifyCheckoutSignature = (orderId: string, paymentId: string, signature: string) =>
  safeEqualHex(signCheckout(orderId, paymentId), signature);

export const verifyWebhookSignature = (rawBody: string, signature: string) =>
  Boolean(env.razorpayWebhookSecret) && safeEqualHex(hmac(env.razorpayWebhookSecret!, rawBody), signature);

type PaymentRow = {
  id: string; booking_id: string; installment_id: string | null; user_id: string;
  amount_minor: number; currency: string; status: string;
};

/**
 * Mark a payment as successful. Idempotent: calling it twice (checkout return + webhook, or a
 * duplicated webhook) records the money exactly once.
 */
export async function finalizePayment(input: { orderId: string; paymentId: string; method?: string | null; amountMinor?: number }) {
  const result = await tx(async (client) => {
    const { rows } = await client.query<PaymentRow>("select * from payments where gateway_order_id = $1 for update", [input.orderId]);
    const payment = rows[0];
    if (!payment) throw new AppError("Unknown payment order.", 404, "not_found");
    if (payment.status === "succeeded") return { payment, already: true as const };
    if (payment.status === "refunded") return { payment, already: true as const };
    if (input.amountMinor !== undefined && input.amountMinor !== payment.amount_minor) {
      throw new AppError("Payment amount does not match the order.", 409, "amount_mismatch");
    }

    const { rows: receiptRows } = await client.query<{ n: number }>("select nextval('receipt_no_seq')::int as n");
    const receipt = `RCPT-${new Date().getUTCFullYear().toString().slice(2)}-${String(receiptRows[0]!.n).padStart(5, "0")}`;
    await client.query(
      `update payments set status = 'succeeded', gateway_payment_id = $2, method = coalesce($3, method),
              receipt_no = $4, paid_at = now(), failure_reason = null where id = $1`,
      [payment.id, input.paymentId, input.method ?? null, receipt],
    );
    if (payment.installment_id) {
      await client.query(
        `update installments set paid_minor = least(paid_minor + $2, amount_minor),
                status = case when paid_minor + $2 >= amount_minor then 'paid' else status end
          where id = $1`,
        [payment.installment_id, payment.amount_minor],
      );
    }
    // The advance (first instalment) confirms an approved booking.
    const { rows: booking } = await client.query<{ reference: string; status: string }>(
      "select reference, status from bookings where id = $1 for update",
      [payment.booking_id],
    );
    const advance = await client.query<{ status: string }>("select status from installments where booking_id = $1 and seq = 1", [payment.booking_id]);
    if (booking[0]?.status === "approved" && advance.rows[0]?.status === "paid") {
      await client.query("update bookings set status = 'confirmed', updated_at = now() where id = $1", [payment.booking_id]);
    }
    await notifyUser(
      payment.user_id,
      "Payment received",
      `We received ${formatMoney(payment.amount_minor, payment.currency)} for booking ${booking[0]?.reference}. Receipt ${receipt}.`,
      { type: "payment", link: "/pilgrim/payments", client },
    );
    return { payment, already: false as const, receipt, reference: booking[0]?.reference };
  });

  if (!result.already) {
    const { rows } = await db.query<{ email: string }>("select email from users where id = $1", [result.payment.user_id]);
    if (rows[0]) {
      const amount = formatMoney(result.payment.amount_minor, result.payment.currency);
      void sendEmail(
        rows[0].email,
        `Payment receipt ${result.receipt}`,
        emailLayout("Payment received", `<p>Thank you. We received <b>${amount}</b> for booking <b>${result.reference}</b>.</p><p>Receipt number: <b>${result.receipt}</b></p>`, {
          label: "View payments",
          url: `${env.appUrl}/pilgrim/payments`,
        }),
      );
    }
  }
  return result;
}

export async function failPayment(orderId: string, reason: string) {
  await db.query(
    "update payments set status = 'failed', failure_reason = $2 where gateway_order_id = $1 and status = 'created'",
    [orderId, reason.slice(0, 250)],
  );
}

/** Issue a gateway refund when the original payment came through Razorpay. */
export async function gatewayRefund(gatewayPaymentId: string, amountMinor: number): Promise<string | null> {
  if (paymentMode() !== "razorpay") return null;
  const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64");
  const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(gatewayPaymentId)}/refund`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({ amount: amountMinor }),
  });
  const body = (await response.json().catch(() => ({}))) as { id?: string };
  if (!response.ok || !body.id) throw new AppError("The gateway rejected the refund. Check the Razorpay dashboard.", 502, "gateway_error");
  return body.id;
}
