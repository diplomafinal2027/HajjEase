import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { errorMessage } from "../../lib/api";
import { formatMoney } from "../../lib/format";
import { createPaymentOrderFn, mockPayFn, reportPaymentFailureFn, verifyPaymentFn } from "../../server/payments.fn";
import { Modal, primaryButton, outlineButton } from "../ui-kit";

type RazorpayOptions = Record<string, unknown>;
declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => { open: () => void; on: (event: string, cb: (response: { error?: { description?: string } }) => void) => void };
  }
}

function loadRazorpay(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

type Order = Awaited<ReturnType<typeof createPaymentOrderFn>>;

/**
 * Starts checkout for one installment. The amount is decided by the server; the browser only
 * receives an order id. With Razorpay keys it opens Razorpay Checkout; without keys (development)
 * it opens a clearly-labelled TEST dialog that completes the order through the same server checks.
 */
export function PayButton({ installmentId, label = "Pay now" }: { installmentId: string; label?: string }) {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [mock, setMock] = useState<Order | null>(null);

  const refresh = async () => {
    await Promise.all(["payments", "primary-booking", "pilgrim-overview", "bookings", "notifications", "unread"].map((key) => client.invalidateQueries({ queryKey: [key] })));
  };

  const start = async () => {
    setBusy(true);
    try {
      const order = await createPaymentOrderFn({ data: { installmentId } });
      if (order.mode === "mock") return setMock(order);
      if (!(await loadRazorpay()) || !window.Razorpay) throw new Error("Could not load the secure checkout. Check your connection and try again.");
      const rzp = new window.Razorpay({
        key: order.keyId, order_id: order.orderId, amount: order.amountMinor, currency: order.currency, name: "HajjEase", description: order.description, prefill: order.prefill, theme: { color: "#0f3d2e" },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            await verifyPaymentFn({ data: { orderId: response.razorpay_order_id, paymentId: response.razorpay_payment_id, signature: response.razorpay_signature } });
            toast.success("Payment successful. Thank you!");
          } catch (error) {
            toast.error(errorMessage(error));
          }
          await refresh();
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      rzp.on("payment.failed", (response) => {
        void reportPaymentFailureFn({ data: { orderId: order.orderId, reason: response.error?.description ?? "Payment failed" } });
        toast.error(response.error?.description ?? "Payment failed. You have not been charged.");
      });
      rzp.open();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const complete = async (outcome: "success" | "failure") => {
    if (!mock) return;
    setBusy(true);
    try {
      const result = await mockPayFn({ data: { orderId: mock.orderId, outcome } });
      if (result.ok) toast.success("Test payment recorded.");
      else toast.error("Test payment declined. Nothing was charged.");
      setMock(null);
      await refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => void start()} disabled={busy} className="rounded-full bg-primary px-3 py-2 text-[11px] font-semibold text-primary-foreground disabled:opacity-60">{busy ? "Please wait…" : label}</button>
      {mock && (
        <Modal title="Test payment" onClose={() => setMock(null)}>
          <p className="rounded-xl border border-accent/40 bg-accent/10 p-3 text-xs leading-5 text-foreground">Test mode: no payment gateway is configured, so no real money moves. Add Razorpay keys to take real payments.</p>
          <p className="mt-4 text-sm text-muted-foreground">{mock.description}</p>
          <p className="mt-1 text-2xl font-semibold text-foreground">{formatMoney(mock.amountMinor, mock.currency)}</p>
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" disabled={busy} onClick={() => void complete("failure")} className={outlineButton}>Decline</button>
            <button type="button" disabled={busy} onClick={() => void complete("success")} className={primaryButton}>Pay (test)</button>
          </div>
        </Modal>
      )}
    </>
  );
}
