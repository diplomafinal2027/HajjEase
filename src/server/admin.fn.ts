import { randomBytes } from "node:crypto";

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { deleteEntity, LIST_SQL, parseEntityValues, saveEntity } from "./admin-entities.server";
import { sendPasswordSetup } from "./account-mail.server";
import { audit } from "./audit.server";
import { loadBookingDetail } from "./booking.server";
import { db, tx } from "./db.server";
import { env } from "./env.server";
import { AppError, guard, notFound } from "./errors.server";

import { notifyUser } from "./notify.server";
import { finalizePayment, gatewayRefund } from "./payments.server";
import { hashPassword } from "./security.server";
import { requireUser } from "./session.server";
import { v } from "./validate.server";
import { documentProgress } from "./pilgrim.fn";
import { ENTITIES, type EntityKey } from "../lib/admin-entities";
import { installmentView } from "../lib/booking-rules";
import { convertCurrencyMinor, formatMoney } from "../lib/format";

const admin = () => requireUser("admin");
const entityKey = z.enum(Object.keys(ENTITIES) as [EntityKey, ...EntityKey[]]);
const like = (q?: string) => (q ? `%${q.replace(/[%_\\]/g, "\\$&")}%` : "%");

/* ───────────── Generic CRUD (packages, departures, hotels, rooms, transport, groups, itinerary) ───────────── */
export const adminListFn = createServerFn({ method: "GET" })
  .inputValidator(v(z.object({ entity: entityKey })))
  .handler(guard(async ({ data }) => { await admin(); return (await db.query(LIST_SQL[data.entity])).rows as Record<string, any>[]; }));

export const adminSaveFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ entity: entityKey, id: z.uuid().optional(), values: z.record(z.string(), z.unknown()) })))
  .handler(
    guard(async ({ data }) => {
      const user = await admin();
      const values = parseEntityValues(data.entity, data.values);
      const id = await saveEntity(data.entity, data.id, values);
      await audit(user, data.id ? `${data.entity}.update` : `${data.entity}.create`, data.entity, id);
      return { id };
    }),
  );

export const adminDeleteFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ entity: entityKey, id: z.uuid() })))
  .handler(guard(async ({ data }) => { const user = await admin(); await deleteEntity(data.entity, data.id); await audit(user, `${data.entity}.delete`, data.entity, data.id); return { ok: true as const }; }));

export const adminLookupsFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    await admin();
    const q = async (sql: string) => (await db.query<{ id: string; label: string }>(sql)).rows;
    const [packages, departures, groups, hotels, bookings] = await Promise.all([
      q("select id, name as label from packages order by name"),
      q("select d.id, p.name || ' · ' || d.season || ' · ' || to_char(d.departure_date,'DD Mon YYYY') as label from departures d join packages p on p.id = d.package_id order by d.departure_date"),
      q("select id, name as label from travel_groups order by name"),
      q("select id, name || ' (' || city || ')' as label from hotels order by city, name"),
      q(`select b.id, b.reference || ' · ' || coalesce((select m.full_name from booking_members m where m.booking_id = b.id and m.is_lead limit 1), '') as label
           from bookings b where b.status in ('approved','confirmed') order by b.created_at desc limit 300`),
    ]);
    return { packages, departures, groups, hotels, bookings };
  }),
);

/* ───────────── Dashboard ───────────── */
export const adminDashboardFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await admin();
    const one = async <T,>(sql: string) => (await db.query<{ n: T }>(sql)).rows[0]!.n;
    const [bookings, pilgrims, docs, seats, bookingsPending, refunds, tickets, unassigned] = await Promise.all([
      one<number>("select count(*)::int as n from bookings where status not in ('cancelled','rejected')"),
      one<number>("select coalesce(sum(pilgrim_count),0)::int as n from bookings where status not in ('cancelled','rejected')"),
      one<number>("select count(*)::int as n from documents where status = 'pending'"),
      one<number>(`select coalesce(sum(greatest(d.capacity - coalesce((select sum(b.pilgrim_count) from bookings b where b.departure_id = d.id and b.status not in ('cancelled','rejected')),0),0)),0)::int as n
                     from departures d where d.is_active and d.departure_date > current_date`),
      one<number>("select count(*)::int as n from bookings where status = 'pending_review'"),
      one<number>("select count(*)::int as n from refunds where status = 'requested'"),
      one<number>("select count(*)::int as n from support_tickets where status <> 'resolved'"),
      one<number>("select count(*)::int as n from bookings where status in ('approved','confirmed') and group_id is null"),
    ]);
    const [revenueByCurrency, pendingByCurrency] = await Promise.all([
      db.query<{ currency: string; amount: number }>(
        "select currency, coalesce(sum(amount_minor),0)::bigint as amount from payments where status = 'succeeded' group by currency",
      ),
      db.query<{ currency: string; amount: number }>(
        `select b.currency, coalesce(sum(i.amount_minor - i.paid_minor),0)::bigint as amount
           from installments i join bookings b on b.id = i.booking_id
          where b.status in ('approved','confirmed') and i.status = 'pending' group by b.currency`,
      ),
    ]);
    const totalInAppCurrency = (rows: { currency: string; amount: number }[]) =>
      rows.reduce((total, row) => total + convertCurrencyMinor(row.amount, row.currency, env.currency), 0);
    const revenue = totalInAppCurrency(revenueByCurrency.rows);
    const pending = totalInAppCurrency(pendingByCurrency.rows);
    const monthlyRows = await db.query<{ m: string; currency: string | null; total: number }>(
      `select to_char(g.m, 'YYYY-MM') as m, p.currency, coalesce(sum(p.amount_minor),0)::bigint as total
         from generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') g(m)
         left join payments p on p.status = 'succeeded' and date_trunc('month', p.paid_at) = g.m
        group by g.m, p.currency order by g.m`,
    );
    const monthlyTotals = new Map<string, number>();
    for (const row of monthlyRows.rows) {
      if (!monthlyTotals.has(row.m)) monthlyTotals.set(row.m, 0);
      if (row.currency) {
        monthlyTotals.set(row.m, monthlyTotals.get(row.m)! + convertCurrencyMinor(row.total, row.currency, env.currency));
      }
    }
    const monthly = [...monthlyTotals].map(([m, total]) => ({ m, total }));
    const byTier = await db.query<{ tier: string; n: number }>(
      `select p.tier, count(b.id)::int as n from packages p left join departures d on d.package_id = p.id
         left join bookings b on b.departure_id = d.id and b.status not in ('cancelled','rejected') group by p.tier order by n desc`,
    );
    const recent = await db.query(
      `select b.id, b.reference, b.status, coalesce((select m.full_name from booking_members m where m.booking_id = b.id and m.is_lead limit 1),'—') as pilgrim, p.name as package
         from bookings b join departures d on d.id = b.departure_id join packages p on p.id = d.package_id order by b.created_at desc limit 5`,
    );
    return {
      adminName: user.fullName, currency: env.currency,
      metrics: { bookings, pilgrims, revenue, pending, docs, seats },
      attention: { docs, bookingsPending, refunds, tickets, unassigned },
      monthly, byTier: byTier.rows, recent: recent.rows as { id: string; reference: string; status: string; pilgrim: string; package: string }[],
    };
  }),
);

/* ───────────── Bookings ───────────── */
export const adminBookingsFn = createServerFn({ method: "GET" })
  .inputValidator(v(z.object({ q: z.string().max(80).optional(), status: z.string().max(30).optional() })))
  .handler(
    guard(async ({ data }) => {
      await admin();
      const { rows } = await db.query(
        `select b.id, b.reference, b.status, b.total_minor as "totalMinor", b.currency, b.pilgrim_count as "pilgrimCount", b.created_at as "createdAt",
                p.name as "packageName", d.season, g.name as "groupName",
                coalesce((select m.full_name from booking_members m where m.booking_id = b.id and m.is_lead limit 1), '—') as "leadName",
                coalesce((select sum(i.paid_minor) from installments i where i.booking_id = b.id),0)::int as "paidMinor"
           from bookings b join departures d on d.id = b.departure_id join packages p on p.id = d.package_id left join travel_groups g on g.id = b.group_id
          where ($2::text is null or b.status = $2)
            and (b.reference ilike $1 or p.name ilike $1 or exists (select 1 from booking_members m where m.booking_id = b.id and m.full_name ilike $1))
          order by b.created_at desc limit 300`,
        [like(data.q), data.status || null],
      );
      return rows as { id: string; reference: string; status: string; totalMinor: number; currency: string; pilgrimCount: number; createdAt: string; packageName: string; season: string; groupName: string | null; leadName: string; paidMinor: number }[];
    }),
  );

export const adminBookingDetailFn = createServerFn({ method: "GET" })
  .inputValidator(v(z.object({ id: z.uuid() })))
  .handler(
    guard(async ({ data }) => {
      const user = await admin();
      const booking = await loadBookingDetail(data.id, user);
      const owner = (await db.query<{ email: string; phone: string | null }>(`select u.email, p.phone from bookings b join users u on u.id = b.user_id left join profiles p on p.user_id = u.id where b.id = $1`, [data.id])).rows[0]!;
      return { booking, owner, docs: documentProgress(booking) };
    }),
  );

const TRANSITIONS: Record<string, string[]> = {
  pending_review: ["approved", "needs_correction", "rejected"],
  needs_correction: ["approved", "rejected", "cancelled"],
  approved: ["needs_correction", "cancelled", "rejected"],
  confirmed: ["cancelled"],
};

export const adminSetBookingStatusFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ id: z.uuid(), status: z.enum(["approved", "needs_correction", "rejected", "cancelled"]), note: z.string().trim().max(500).optional() })))
  .handler(
    guard(async ({ data }) => {
      const user = await admin();
      if ((data.status === "needs_correction" || data.status === "rejected") && !data.note) throw new AppError("Add a short note so the pilgrim knows what to fix.", 400);
      const info = await tx(async (client) => {
        const { rows } = await client.query<{ status: string; reference: string; user_id: string }>("select status, reference, user_id from bookings where id = $1 for update", [data.id]);
        const booking = rows[0];
        if (!booking) throw notFound("Booking");
        if (!TRANSITIONS[booking.status]?.includes(data.status)) throw new AppError(`A ${booking.status.replace("_", " ")} booking cannot be moved to ${data.status.replace("_", " ")}.`, 409);
        await client.query("update bookings set status = $2, admin_note = $3, updated_at = now() where id = $1", [data.id, data.status, data.note ?? null]);
        await audit(user, `booking.${data.status}`, "booking", data.id, { from: booking.status, note: data.note }, client);
        const copy: Record<string, [string, string]> = {
          approved: ["Booking approved — payment is now open", `Your booking ${booking.reference} has been approved. You can now pay your advance from the Payments page.`],
          needs_correction: ["Your booking needs a few changes", `${booking.reference}: ${data.note}`],
          rejected: ["Your booking could not be accepted", `${booking.reference}: ${data.note}`],
          cancelled: ["Your booking was cancelled", `${booking.reference} has been cancelled by the agency.${data.note ? ` ${data.note}` : ""}`],
        };
        const [title, body] = copy[data.status]!;
        await notifyUser(booking.user_id, title, body, { type: "booking", link: "/pilgrim/bookings", email: true, client });
        return booking;
      });
      return { ok: true as const, reference: info.reference };
    }),
  );

export const adminAssignGroupFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ bookingId: z.uuid(), groupId: z.uuid().nullable() })))
  .handler(
    guard(async ({ data }) => {
      const user = await admin();
      await tx(async (client) => {
        if (data.groupId) {
          const g = (await client.query<{ capacity: number }>("select capacity from travel_groups where id = $1 for update", [data.groupId])).rows[0];
          if (!g) throw notFound("Group");
          const taken = (await client.query<{ n: number }>("select coalesce(sum(pilgrim_count),0)::int as n from bookings where group_id = $1 and id <> $2 and status not in ('cancelled','rejected')", [data.groupId, data.bookingId])).rows[0]!.n;
          const mine = (await client.query<{ n: number }>("select pilgrim_count as n from bookings where id = $1", [data.bookingId])).rows[0]?.n ?? 0;
          if (taken + mine > g.capacity) throw new AppError(`That group only has ${Math.max(g.capacity - taken, 0)} places left.`, 409);
        }
        const { rowCount } = await client.query("update bookings set group_id = $2, updated_at = now() where id = $1", [data.bookingId, data.groupId]);
        if (!rowCount) throw notFound("Booking");
      });
      await audit(user, "booking.assign_group", "booking", data.bookingId, { groupId: data.groupId });
      return { ok: true as const };
    }),
  );

/* ───────────── Pilgrims ───────────── */
export const adminPilgrimsFn = createServerFn({ method: "GET" })
  .inputValidator(v(z.object({ q: z.string().max(80).optional() })))
  .handler(
    guard(async ({ data }) => {
      await admin();
      const { rows } = await db.query(
        `select m.id, m.full_name as "fullName", m.relation, m.nationality, m.passport_number as "passportNumber", b.reference, b.status, b.id as "bookingId",
                p.name as "packageName", g.name as "groupName",
                (select count(*)::int from documents d where d.member_id = m.id and d.status = 'approved') as "approvedDocs"
           from booking_members m join bookings b on b.id = m.booking_id join departures dp on dp.id = b.departure_id join packages p on p.id = dp.package_id
           left join travel_groups g on g.id = b.group_id
          where b.status not in ('cancelled','rejected') and (m.full_name ilike $1 or b.reference ilike $1 or m.passport_number ilike $1)
          order by b.created_at desc, m.is_lead desc limit 400`,
        [like(data.q)],
      );
      return rows as { id: string; fullName: string; relation: string; nationality: string | null; passportNumber: string | null; reference: string; status: string; bookingId: string; packageName: string; groupName: string | null; approvedDocs: number }[];
    }),
  );

/* ───────────── Documents ───────────── */
export const adminDocumentsFn = createServerFn({ method: "GET" })
  .inputValidator(v(z.object({ status: z.enum(["pending", "approved", "needs_correction"]).optional() })))
  .handler(
    guard(async ({ data }) => {
      await admin();
      const { rows } = await db.query(
        `select d.id, d.type, d.status, d.original_name as "originalName", d.review_note as "reviewNote", d.created_at as "createdAt",
                b.reference, coalesce(m.full_name, (select x.full_name from booking_members x where x.booking_id = b.id and x.is_lead limit 1)) as "memberName"
           from documents d join bookings b on b.id = d.booking_id left join booking_members m on m.id = d.member_id
          where ($1::text is null or d.status = $1) order by (d.status = 'pending') desc, d.created_at desc limit 300`,
        [data.status ?? null],
      );
      return rows as { id: string; type: string; status: string; originalName: string; reviewNote: string | null; createdAt: string; reference: string; memberName: string }[];
    }),
  );

export const reviewDocumentFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ id: z.uuid(), status: z.enum(["approved", "needs_correction", "pending"]), note: z.string().trim().max(300).optional() })))
  .handler(
    guard(async ({ data }) => {
      const user = await admin();
      if (data.status === "needs_correction" && !data.note) throw new AppError("Tell the pilgrim what to fix.", 400);
      const { rows } = await db.query<{ user_id: string; type: string; reference: string }>(
        `update documents d set status = $2, review_note = $3, reviewer_id = $4, reviewed_at = now() from bookings b
          where d.id = $1 and b.id = d.booking_id returning d.user_id, d.type, b.reference`,
        [data.id, data.status, data.status === "approved" ? null : (data.note ?? null), user.id],
      );
      if (!rows[0]) throw notFound("Document");
      await audit(user, `document.${data.status}`, "document", data.id, { note: data.note });
      if (data.status !== "pending") {
        await notifyUser(rows[0].user_id, data.status === "approved" ? "Document approved" : "Please re-upload a document",
          data.status === "approved" ? `${rows[0].reference}: your ${rows[0].type.replace("_", " ")} was approved.` : `${rows[0].reference}: ${data.note}`,
          { type: "document", link: "/pilgrim/documents", email: data.status === "needs_correction" });
      }
      return { ok: true as const };
    }),
  );

/* ───────────── Payments, installments, refunds ───────────── */
export const adminPaymentsFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    await admin();
    const { rows } = await db.query(
      `select p.id, p.amount_minor as "amountMinor", p.currency, p.gateway, p.method, p.status, p.receipt_no as "receiptNo", p.paid_at as "paidAt", p.created_at as "createdAt", p.failure_reason as "failureReason",
              b.reference, coalesce((select m.full_name from booking_members m where m.booking_id = b.id and m.is_lead limit 1),'—') as "leadName", i.label as "installmentLabel"
         from payments p join bookings b on b.id = p.booking_id left join installments i on i.id = p.installment_id
        where p.status <> 'created' order by coalesce(p.paid_at, p.created_at) desc limit 300`,
    );
    return rows as { id: string; amountMinor: number; currency: string; gateway: string; method: string | null; status: string; receiptNo: string | null; paidAt: string | null; createdAt: string; failureReason: string | null; reference: string; leadName: string; installmentLabel: string | null }[];
  }),
);

export const adminInstallmentsFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    await admin();
    const { rows } = await db.query(
      `select i.id, i.label, i.due_date as "dueDate", i.amount_minor as "amountMinor", i.paid_minor as "paidMinor", b.reference, b.currency, b.status as "bookingStatus",
              coalesce((select m.full_name from booking_members m where m.booking_id = b.id and m.is_lead limit 1),'—') as "leadName"
         from installments i join bookings b on b.id = i.booking_id where b.status in ('approved','confirmed','pending_review','needs_correction') order by i.due_date, b.reference limit 400`,
    );
    return rows.map((row) => ({ ...row, view: installmentView(row) })) as { id: string; label: string; dueDate: string; amountMinor: number; paidMinor: number; reference: string; currency: string; bookingStatus: string; leadName: string; view: string }[];
  }),
);

export const recordManualPaymentFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ installmentId: z.uuid(), amount: z.coerce.number().positive().optional(), method: z.enum(["bank_transfer", "cash", "cheque", "upi"]), note: z.string().trim().max(200).optional() })))
  .handler(
    guard(async ({ data }) => {
      const user = await admin();
      const { rows } = await db.query<{ amount_minor: number; paid_minor: number; booking_id: string; user_id: string; currency: string; status: string }>(
        `select i.amount_minor, i.paid_minor, i.booking_id, b.user_id, b.currency, b.status from installments i join bookings b on b.id = i.booking_id where i.id = $1`, [data.installmentId]);
      const item = rows[0];
      if (!item) throw notFound("Installment");
      if (!["approved", "confirmed"].includes(item.status)) throw new AppError("Approve the booking before recording payments.", 409);
      const remaining = item.amount_minor - item.paid_minor;
      const amount = data.amount ? Math.round(data.amount * 100) : remaining;
      if (amount <= 0 || amount > remaining) throw new AppError(`Amount must be between 0.01 and ${(remaining / 100).toFixed(2)}.`, 400);
      const orderId = `manual_${randomBytes(8).toString("hex")}`;
      await db.query(
        `insert into payments (booking_id, installment_id, user_id, amount_minor, currency, gateway, method, status, gateway_order_id, note)
         values ($1,$2,$3,$4,$5,'manual',$6,'created',$7,$8)`,
        [item.booking_id, data.installmentId, item.user_id, amount, item.currency, data.method, orderId, data.note ?? null],
      );
      await finalizePayment({ orderId, paymentId: `${orderId}_pay`, method: data.method });
      await audit(user, "payment.manual", "installment", data.installmentId, { amount, method: data.method });
      return { ok: true as const };
    }),
  );

export const adminRefundsFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    await admin();
    const refunds = await db.query(
      `select r.id, r.amount_minor as "amountMinor", r.reason, r.status, r.created_at as "createdAt", r.processed_at as "processedAt", b.reference, b.currency,
              coalesce((select m.full_name from booking_members m where m.booking_id = b.id and m.is_lead limit 1),'—') as "leadName"
         from refunds r join bookings b on b.id = r.booking_id order by (r.status = 'requested') desc, r.created_at desc limit 200`,
    );
    const payable = await db.query(
      `select p.id, p.amount_minor - coalesce((select sum(r.amount_minor) from refunds r where r.payment_id = p.id and r.status <> 'rejected'),0) as "refundableMinor",
              p.currency, b.reference, p.receipt_no as "receiptNo"
         from payments p join bookings b on b.id = p.booking_id where p.status = 'succeeded' order by p.paid_at desc limit 200`,
    );
    return {
      refunds: refunds.rows as { id: string; amountMinor: number; reason: string | null; status: string; createdAt: string; processedAt: string | null; reference: string; currency: string; leadName: string }[],
      payments: (payable.rows as { id: string; refundableMinor: number; currency: string; reference: string; receiptNo: string | null }[]).filter((p) => p.refundableMinor > 0),
    };
  }),
);

export const createRefundFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ paymentId: z.uuid(), amount: z.coerce.number().positive().optional(), reason: z.string().trim().min(3, "Add a reason.").max(300) })))
  .handler(
    guard(async ({ data }) => {
      const user = await admin();
      const { rows } = await db.query<{ amount_minor: number; booking_id: string; refunded: number }>(
        `select p.amount_minor, p.booking_id, coalesce((select sum(r.amount_minor) from refunds r where r.payment_id = p.id and r.status <> 'rejected'),0)::int as refunded
           from payments p where p.id = $1 and p.status = 'succeeded'`, [data.paymentId]);
      const payment = rows[0];
      if (!payment) throw notFound("Payment");
      const refundable = payment.amount_minor - payment.refunded;
      const amount = data.amount ? Math.round(data.amount * 100) : refundable;
      if (amount <= 0 || amount > refundable) throw new AppError(`You can refund up to ${(refundable / 100).toFixed(2)} on this payment.`, 400);
      const { rows: created } = await db.query<{ id: string }>(
        "insert into refunds (payment_id, booking_id, amount_minor, reason, requested_by) values ($1,$2,$3,$4,$5) returning id", [data.paymentId, payment.booking_id, amount, data.reason, user.id]);
      await audit(user, "refund.create", "refund", created[0]!.id, { amount });
      return { id: created[0]!.id };
    }),
  );

export const processRefundFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ id: z.uuid(), decision: z.enum(["process", "reject"]) })))
  .handler(
    guard(async ({ data }) => {
      const user = await admin();
      const refund = (await db.query<{ status: string; amount_minor: number; payment_id: string; booking_id: string }>("select status, amount_minor, payment_id, booking_id from refunds where id = $1", [data.id])).rows[0];
      if (!refund) throw notFound("Refund");
      if (refund.status !== "requested") throw new AppError("This refund was already handled.", 409);
      if (data.decision === "reject") {
        await db.query("update refunds set status = 'rejected', processed_by = $2, processed_at = now() where id = $1", [data.id, user.id]);
        await audit(user, "refund.reject", "refund", data.id);
        return { ok: true as const };
      }
      const payment = (await db.query<{ gateway_payment_id: string | null; installment_id: string | null; amount_minor: number; user_id: string; currency: string }>("select gateway_payment_id, installment_id, amount_minor, user_id, currency from payments where id = $1", [refund.payment_id])).rows[0]!;
      const gatewayRefundId = payment.gateway_payment_id ? await gatewayRefund(payment.gateway_payment_id, refund.amount_minor) : null;
      await tx(async (client) => {
        await client.query("update refunds set status = 'processed', gateway_refund_id = $2, processed_by = $3, processed_at = now() where id = $1", [data.id, gatewayRefundId, user.id]);
        const done = (await client.query<{ n: number }>("select coalesce(sum(amount_minor),0)::int as n from refunds where payment_id = $1 and status = 'processed'", [refund.payment_id])).rows[0]!.n;
        if (done >= payment.amount_minor) await client.query("update payments set status = 'refunded' where id = $1", [refund.payment_id]);
        if (payment.installment_id) {
          await client.query("update installments set paid_minor = greatest(paid_minor - $2, 0), status = 'pending' where id = $1", [payment.installment_id, refund.amount_minor]);
        }
        await notifyUser(payment.user_id, "Refund processed", `A refund of ${formatMoney(refund.amount_minor, payment.currency)} has been issued.`, { type: "payment", link: "/pilgrim/payments", email: true, client });
        await audit(user, "refund.process", "refund", data.id, { gatewayRefundId }, client);
      });
      return { ok: true as const };
    }),
  );

/* ───────────── Announcements & notifications ───────────── */
export const adminAnnouncementsFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    await admin();
    const { rows } = await db.query(
      `select a.id, a.title, a.body, a.created_at as "createdAt", coalesce(g.name, 'Everyone') as audience from announcements a left join travel_groups g on g.id = a.group_id order by a.created_at desc limit 100`);
    return rows as { id: string; title: string; body: string; createdAt: string; audience: string }[];
  }),
);

export const sendAnnouncementFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ groupId: z.uuid().nullable(), title: z.string().trim().min(3).max(120), body: z.string().trim().min(3).max(1000) })))
  .handler(
    guard(async ({ data }) => {
      const user = await admin();
      const recipients = await tx(async (client) => {
        await client.query("insert into announcements (group_id, title, body, created_by) values ($1,$2,$3,$4)", [data.groupId, data.title, data.body, user.id]);
        const { rows } = await client.query<{ user_id: string }>(
          `select distinct b.user_id from bookings b where b.status in ('approved','confirmed') and ($1::uuid is null or b.group_id = $1)`, [data.groupId]);
        for (const r of rows) await notifyUser(r.user_id, data.title, data.body, { type: "announcement", client });
        return rows.length;
      });
      await audit(user, "announcement.send", "announcement", undefined, { groupId: data.groupId, recipients });
      return { recipients };
    }),
  );

/* ───────────── Support ───────────── */
export const adminTicketsFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    await admin();
    const { rows } = await db.query(
      `select t.id, t.topic, t.subject, t.message, t.status, t.reply, t.created_at as "createdAt", p.full_name as "fullName", u.email
         from support_tickets t join users u on u.id = t.user_id left join profiles p on p.user_id = u.id order by (t.status = 'resolved') asc, t.created_at desc limit 200`);
    return rows as { id: string; topic: string; subject: string; message: string; status: string; reply: string | null; createdAt: string; fullName: string; email: string }[];
  }),
);

export const replyTicketFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ id: z.uuid(), reply: z.string().trim().min(2).max(2000), status: z.enum(["in_progress", "resolved"]) })))
  .handler(
    guard(async ({ data }) => {
      const user = await admin();
      const { rows } = await db.query<{ user_id: string; subject: string }>(
        "update support_tickets set reply = $2, status = $3, replied_by = $4, updated_at = now() where id = $1 returning user_id, subject", [data.id, data.reply, data.status, user.id]);
      if (!rows[0]) throw notFound("Ticket");
      await notifyUser(rows[0].user_id, `Reply: ${rows[0].subject}`, data.reply, { type: "support", link: "/pilgrim/support", email: true });
      await audit(user, "ticket.reply", "ticket", data.id);
      return { ok: true as const };
    }),
  );

/* ───────────── Reports ───────────── */
export const adminReportFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await admin();
    const { rows } = await db.query(
      `select b.reference, coalesce((select m.full_name from booking_members m where m.booking_id = b.id and m.is_lead limit 1),'') as lead, u.email, p.name as package, d.season, b.currency,
              b.pilgrim_count as pilgrims, b.total_minor / 100.0 as total, coalesce((select sum(i.paid_minor) from installments i where i.booking_id = b.id),0) / 100.0 as paid,
              b.status, coalesce(g.name,'') as "group", b.created_at::date::text as created
         from bookings b join users u on u.id = b.user_id join departures d on d.id = b.departure_id join packages p on p.id = d.package_id left join travel_groups g on g.id = b.group_id
        order by b.created_at desc`);
    await audit(user, "report.export", "report", "bookings", { rows: rows.length });
    return rows as Record<string, string | number>[];
  }),
);

/* ───────────── Staff management ───────────── */
export const adminStaffFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    await admin();
    const staff = await db.query(
      `select u.id, u.email, u.status, p.full_name as "fullName", u.last_login_at as "lastLoginAt",
              coalesce((select json_agg(json_build_object('groupId', g.id, 'group', g.name, 'role', sa.role) order by g.name) from staff_assignments sa join travel_groups g on g.id = sa.group_id where sa.staff_user_id = u.id), '[]') as assignments
         from users u left join profiles p on p.user_id = u.id where u.role = 'staff' order by p.full_name`);
    const groups = await db.query<{ id: string; name: string }>("select id, name from travel_groups order by name");
    return { staff: staff.rows as { id: string; email: string; status: string; fullName: string; lastLoginAt: string | null; assignments: { groupId: string; group: string; role: string }[] }[], groups: groups.rows };
  }),
);

export const createStaffFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ fullName: z.string().trim().min(2).max(120), email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email.")) })))
  .handler(
    guard(async ({ data }) => {
      const user = await admin();
      if ((await db.query("select 1 from users where lower(email) = $1", [data.email])).rows[0]) throw new AppError("A user with this email already exists.", 409);
      const id = await tx(async (client) => {
        const { rows } = await client.query<{ id: string }>("insert into users (email, password_hash, role, email_verified_at) values ($1,$2,'staff', now()) returning id", [data.email, await hashPassword(randomBytes(24).toString("base64url"))]);
        await client.query("insert into profiles (user_id, full_name) values ($1,$2)", [rows[0]!.id, data.fullName]);
        return rows[0]!.id;
      });
      // Invite link lets the staff member choose their own password (72 h). Shown here too in case e-mail is not configured.
      const inviteUrl = await sendPasswordSetup(id, data.email, data.fullName, 72, true);
      await audit(user, "staff.create", "user", id);
      return { id, inviteUrl };
    }),
  );

export const assignStaffFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ staffId: z.uuid(), groupId: z.uuid(), role: z.enum(["leader", "assistant"]), remove: z.boolean().optional() })))
  .handler(
    guard(async ({ data }) => {
      const user = await admin();
      if (data.remove) await db.query("delete from staff_assignments where staff_user_id = $1 and group_id = $2", [data.staffId, data.groupId]);
      else {
        const isStaff = await db.query("select 1 from users where id = $1 and role = 'staff'", [data.staffId]);
        if (!isStaff.rows[0]) throw notFound("Staff member");
        await db.query(`insert into staff_assignments (staff_user_id, group_id, role) values ($1,$2,$3) on conflict (staff_user_id, group_id) do update set role = excluded.role`, [data.staffId, data.groupId, data.role]);
      }
      await audit(user, data.remove ? "staff.unassign" : "staff.assign", "user", data.staffId, { groupId: data.groupId });
      return { ok: true as const };
    }),
  );

export const setUserStatusFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ userId: z.uuid(), status: z.enum(["active", "disabled"]) })))
  .handler(
    guard(async ({ data }) => {
      const user = await admin();
      if (data.userId === user.id) throw new AppError("You cannot disable your own account.", 400);
      await db.query("update users set status = $2 where id = $1 and role = 'staff'", [data.userId, data.status]);
      if (data.status === "disabled") await db.query("delete from sessions where user_id = $1", [data.userId]);
      await audit(user, `user.${data.status}`, "user", data.userId);
      return { ok: true as const };
    }),
  );

/* ───────────── Settings & audit ───────────── */
const agencySchema = z.object({ name: z.string().trim().min(2).max(100), email: z.union([z.literal(""), z.email()]), phone: z.string().trim().max(30), address: z.string().trim().max(300), emergencyPhone: z.string().trim().max(30) });

export const getSettingsFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    await admin();
    const row = (await db.query<{ value: z.infer<typeof agencySchema> }>("select value from settings where key = 'agency'")).rows[0];
    return { agency: { name: "HajjEase", email: "", phone: "", address: "", emergencyPhone: "", ...(row?.value ?? {}) }, paymentMode: (await import("./env.server")).paymentMode(), emailConfigured: Boolean(env.resendApiKey), storage: env.supabaseUrl ? "Supabase Storage" : "Local private disk" };
  }),
);

export const saveSettingsFn = createServerFn({ method: "POST" })
  .inputValidator(v(agencySchema))
  .handler(
    guard(async ({ data }) => {
      const user = await admin();
      await db.query(`insert into settings (key, value) values ('agency', $1::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()`, [JSON.stringify(data)]);
      await audit(user, "settings.update", "settings", "agency");
      return { ok: true as const };
    }),
  );

export const adminAuditFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    await admin();
    const { rows } = await db.query(
      `select a.id, a.action, a.entity, a.entity_id as "entityId", a.actor_role as "actorRole", a.created_at as "createdAt", a.ip, coalesce(p.full_name, u.email, 'system') as actor, a.meta
         from audit_logs a left join users u on u.id = a.actor_id left join profiles p on p.user_id = a.actor_id order by a.id desc limit 200`);
    return rows as { id: number; action: string; entity: string | null; entityId: string | null; actorRole: string | null; createdAt: string; ip: string | null; actor: string; meta: Record<string, any> }[];
  }),
);

export const adminEmailOutboxFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    await admin();
    const { rows } = await db.query(`select id, to_email as "to", subject, status, error, created_at as "createdAt" from email_outbox order by created_at desc limit 50`);
    return rows as { id: string; to: string; subject: string; status: string; error: string | null; createdAt: string }[];
  }),
);

