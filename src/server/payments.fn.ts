import { randomBytes } from "node:crypto";

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { audit } from "./audit.server";
import { db } from "./db.server";
import { env, paymentMode } from "./env.server";
import { AppError, forbidden, guard, notFound } from "./errors.server";
import { createGatewayOrder, failPayment, finalizePayment, signCheckout, verifyCheckoutSignature } from "./payments.server";
import { requireUser } from "./session.server";
import { v } from "./validate.server";

export const paymentConfigFn = createServerFn({ method: "GET" }).handler(async () => ({ mode: paymentMode() }));

export const createPaymentOrderFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ installmentId: z.uuid() })))
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser("pilgrim");
      const { rows } = await db.query<{ amount_minor: number; paid_minor: number; status: string; user_id: string; booking_id: string; booking_status: string; currency: string; reference: string; label: string }>(
        `select i.amount_minor, i.paid_minor, i.status, i.booking_id, i.label, b.user_id, b.status as booking_status, b.currency, b.reference
           from installments i join bookings b on b.id = i.booking_id where i.id = $1`,
        [data.installmentId],
      );
      const item = rows[0];
      if (!item) throw notFound("Installment");
      if (item.user_id !== user.id) throw forbidden();
      if (!["approved", "confirmed"].includes(item.booking_status)) {
        throw new AppError("Payment opens once our team has approved your booking and documents.", 409, "not_payable");
      }
      if (item.status === "paid" || item.paid_minor >= item.amount_minor) throw new AppError("This installment is already paid.", 409);
      // The amount ALWAYS comes from our database, never from the browser.
      const amountMinor = item.amount_minor - item.paid_minor;
      const mode = paymentMode();

      const reusable = await db.query<{ gateway_order_id: string; gateway: string }>(
        `select gateway_order_id, gateway from payments where installment_id = $1 and user_id = $2 and status = 'created'
            and amount_minor = $3 and created_at > now() - interval '30 minutes' and gateway = $4 order by created_at desc limit 1`,
        [data.installmentId, user.id, amountMinor, mode],
      );
      let orderId = reusable.rows[0]?.gateway_order_id;
      if (!orderId) {
        const order = await createGatewayOrder({ amountMinor, currency: item.currency, receipt: `${item.reference}-${item.label}`.replace(/[^\w-]/g, "_"), notes: { booking: item.reference, installment: item.label } });
        orderId = order.orderId;
        await db.query(
          `insert into payments (booking_id, installment_id, user_id, amount_minor, currency, gateway, status, gateway_order_id)
           values ($1,$2,$3,$4,$5,$6,'created',$7)`,
          [item.booking_id, data.installmentId, user.id, amountMinor, item.currency, mode === "razorpay" ? "razorpay" : "mock", orderId],
        );
      }
      return {
        mode: mode as "razorpay" | "mock", orderId, amountMinor, currency: item.currency,
        keyId: mode === "razorpay" ? env.razorpayKeyId! : null,
        description: `${item.reference} · ${item.label}`,
        prefill: { name: user.fullName, email: user.email, contact: user.phone ?? "" },
      };
    }),
  );

async function ownedPayment(orderId: string, userId: string) {
  const { rows } = await db.query<{ gateway: string; status: string }>("select gateway, status from payments where gateway_order_id = $1 and user_id = $2", [orderId, userId]);
  if (!rows[0]) throw forbidden();
  return rows[0];
}

export const verifyPaymentFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ orderId: z.string().min(5).max(80), paymentId: z.string().min(5).max(80), signature: z.string().min(10).max(200) })))
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser("pilgrim");
      await ownedPayment(data.orderId, user.id);
      if (!verifyCheckoutSignature(data.orderId, data.paymentId, data.signature)) {
        await audit(user, "payment.bad_signature", "payment", data.orderId);
        throw new AppError("We could not verify this payment. If money was deducted it will be reconciled automatically.", 400, "bad_signature");
      }
      const result = await finalizePayment({ orderId: data.orderId, paymentId: data.paymentId });
      return { ok: true as const, already: result.already };
    }),
  );

export const reportPaymentFailureFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ orderId: z.string().min(5).max(80), reason: z.string().max(250).default("Payment was not completed") })))
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser("pilgrim");
      await ownedPayment(data.orderId, user.id);
      await failPayment(data.orderId, data.reason);
      return { ok: true as const };
    }),
  );

/** TEST gateway only: completes or fails a mock order through the same finalisation path as Razorpay. */
export const mockPayFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ orderId: z.string().min(5).max(80), outcome: z.enum(["success", "failure"]) })))
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser("pilgrim");
      const payment = await ownedPayment(data.orderId, user.id);
      if (paymentMode() !== "mock" || payment.gateway !== "mock") throw forbidden();
      if (data.outcome === "failure") {
        await failPayment(data.orderId, "Test payment declined");
        return { ok: false as const };
      }
      const paymentId = `pay_mock_${randomBytes(8).toString("hex")}`;
      if (!verifyCheckoutSignature(data.orderId, paymentId, signCheckout(data.orderId, paymentId))) throw forbidden();
      await finalizePayment({ orderId: data.orderId, paymentId, method: "test-card" });
      return { ok: true as const };
    }),
  );
