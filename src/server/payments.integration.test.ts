// @vitest-environment node
// Runs against a real Postgres. Skipped automatically when DATABASE_URL is not set.
import { afterAll, describe, expect, it } from "vitest";

const enabled = Boolean(process.env["DATABASE_URL"]);

describe.skipIf(!enabled)("payments (database)", () => {
  afterAll(async () => {
    const { closePool } = await import("./db.server");
    await closePool();
  });

  async function setup() {
    const { db } = await import("./db.server");
    const user = (await db.query<{ id: string }>(
      `insert into users (email, password_hash, role, status) values ($1,'x','pilgrim','active') returning id`, [`it-${Date.now()}-${Math.random()}@test.local`])).rows[0]!;
    const dep = (await db.query<{ id: string }>("select id from departures limit 1")).rows[0]!;
    const booking = (await db.query<{ id: string }>(
      `insert into bookings (reference, user_id, departure_id, status, pilgrim_count, room_sharing, total_minor, currency)
       values ('IT-' || nextval('booking_ref_seq'), $1,$2,'approved',1,'double',100000,'USD') returning id`, [user.id, dep.id])).rows[0]!;
    const inst = (await db.query<{ id: string }>(
      `insert into installments (booking_id, seq, label, due_date, amount_minor) values ($1,1,'Advance payment', current_date + 7, 30000) returning id`, [booking.id])).rows[0]!;
    const orderId = `order_it_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    await db.query(
      `insert into payments (booking_id, installment_id, user_id, amount_minor, currency, status, gateway, gateway_order_id) values ($1,$2,$3,30000,'USD','created','mock',$4)`, [booking.id, inst.id, user.id, orderId]);
    return { db, user, booking, inst, orderId };
  }

  it("finalizePayment records money exactly once and confirms the booking", async () => {
    const { finalizePayment } = await import("./payments.server");
    const { db, booking, inst, orderId } = await setup();
    const first = await finalizePayment({ orderId, paymentId: "pay_1", amountMinor: 30000 });
    const second = await finalizePayment({ orderId, paymentId: "pay_1", amountMinor: 30000 });
    expect(first.already).toBe(false);
    expect(second.already).toBe(true);
    const i = (await db.query("select paid_minor, status from installments where id = $1", [inst.id])).rows[0];
    expect(i).toMatchObject({ paid_minor: 30000, status: "paid" });
    expect((await db.query("select status from bookings where id = $1", [booking.id])).rows[0].status).toBe("confirmed");
    expect((await db.query("select count(*)::int as n from payments where booking_id = $1 and status = 'succeeded'", [booking.id])).rows[0].n).toBe(1);
  });

  it("rejects an amount that does not match the order", async () => {
    const { finalizePayment } = await import("./payments.server");
    const { db, inst, orderId } = await setup();
    await expect(finalizePayment({ orderId, paymentId: "pay_x", amountMinor: 1 })).rejects.toMatchObject({ status: 409 });
    expect((await db.query("select paid_minor from installments where id = $1", [inst.id])).rows[0].paid_minor).toBe(0);
  });

  it("verifies checkout signatures and rejects forged ones", async () => {
    const { signCheckout, verifyCheckoutSignature } = await import("./payments.server");
    const sig = signCheckout("order_a", "pay_a");
    expect(verifyCheckoutSignature("order_a", "pay_a", sig)).toBe(true);
    expect(verifyCheckoutSignature("order_a", "pay_b", sig)).toBe(false);
    expect(verifyCheckoutSignature("order_a", "pay_a", "00".repeat(32))).toBe(false);
    expect(verifyCheckoutSignature("order_a", "pay_a", "not-hex")).toBe(false);
  });
});
