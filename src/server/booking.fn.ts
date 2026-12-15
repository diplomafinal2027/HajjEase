import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { audit } from "./audit.server";
import { loadBookingDetail } from "./booking.server";
import { db, tx, type Db } from "./db.server";
import { env } from "./env.server";
import { AppError, forbidden, guard, notFound } from "./errors.server";
import { emailLayout, sendEmail } from "./mailer.server";
import { notifyAdmins } from "./notify.server";
import { requireUser } from "./session.server";
import { v } from "./validate.server";
import { bookingTotal, buildInstallmentPlan } from "../lib/booking-rules";
import { formatMoney } from "../lib/format";
import type { BookingSummary } from "../lib/types";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.");
export const memberSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the traveller's full name.").max(120),
  relation: z.string().trim().min(2).max(40).default("Other"),
  gender: z.enum(["male", "female"]).optional(),
  dateOfBirth: isoDate.optional().or(z.literal("").transform(() => undefined)),
  nationality: z.string().trim().max(60).optional(),
  passportNumber: z.string().trim().max(30).optional(),
  phone: z.string().trim().max(30).optional(),
});

const EDITABLE = ["pending_review", "needs_correction"];

/** Rebuild total + payment plan after the traveller list changed (only before approval). */
async function recalc(client: Db, bookingId: string) {
  const { rows } = await client.query<{ departure_id: string; status: string; price_minor: number; capacity: number; departure_date: string }>(
    `select b.departure_id, b.status, p.price_minor, d.capacity, d.departure_date
       from bookings b join departures d on d.id = b.departure_id join packages p on p.id = d.package_id
      where b.id = $1 for update of b`,
    [bookingId],
  );
  const booking = rows[0]!;
  if (!EDITABLE.includes(booking.status)) {
    throw new AppError("This booking has already been approved. To change travellers, please open a support request.", 409, "locked");
  }
  const count = (await client.query<{ n: number }>("select count(*)::int as n from booking_members where booking_id = $1", [bookingId])).rows[0]!.n;
  if (count < 1 || count > 10) throw new AppError("A booking needs between 1 and 10 travellers.", 400);
  await client.query("select 1 from departures where id = $1 for update", [booking.departure_id]);
  const others = (await client.query<{ n: number }>(
    `select coalesce(sum(pilgrim_count),0)::int as n from bookings where departure_id = $1 and id <> $2 and status not in ('cancelled','rejected')`,
    [booking.departure_id, bookingId],
  )).rows[0]!.n;
  if (others + count > booking.capacity) throw new AppError(`Only ${Math.max(booking.capacity - others, 0)} seats are left on this departure.`, 409, "sold_out");
  const total = bookingTotal(booking.price_minor, count);
  await client.query("update bookings set pilgrim_count = $2, total_minor = $3, updated_at = now() where id = $1", [bookingId, count, total]);
  await client.query("delete from installments where booking_id = $1", [bookingId]);
  for (const item of buildInstallmentPlan(total, new Date(), booking.departure_date)) {
    await client.query(`insert into installments (booking_id, seq, label, due_date, amount_minor) values ($1,$2,$3,$4,$5)`, [bookingId, item.seq, item.label, item.dueDate, item.amountMinor]);
  }
}

export const createBookingFn = createServerFn({ method: "POST" })
  .inputValidator(
    v(
      z.object({
        departureId: z.uuid("Choose a departure date."),
        roomSharing: z.enum(["double", "triple", "quad"]).default("double"),
        notes: z.string().trim().max(500).optional(),
        members: z.array(memberSchema).min(1, "Add at least one traveller.").max(10, "A booking can include up to 10 travellers."),
      }),
    ),
  )
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser("pilgrim");
      if (env.requireEmailVerification && !user.emailVerified) throw new AppError("Please verify your email before booking.", 403, "email_unverified");

      const open = await db.query<{ n: number }>(
        `select count(*)::int as n from bookings b
          where b.user_id = $1 and b.status in ('pending_review','needs_correction','approved')
            and not exists (select 1 from payments p where p.booking_id = b.id and p.status = 'succeeded')`,
        [user.id],
      );
      if (open.rows[0]!.n >= 3) throw new AppError("You already have 3 bookings awaiting payment or review. Please complete or cancel one first.", 429, "too_many_open");

      const created = await tx(async (client) => {
        const { rows } = await client.query<{ capacity: number; departure_date: string; is_active: boolean; pkg_active: boolean; price_minor: number; currency: string; name: string; season: string }>(
          `select d.capacity, d.departure_date, d.is_active, p.is_active as pkg_active, p.price_minor, p.currency, p.name, d.season
             from departures d join packages p on p.id = d.package_id where d.id = $1 for update of d`,
          [data.departureId],
        );
        const dep = rows[0];
        if (!dep || !dep.is_active || !dep.pkg_active) throw notFound("Departure");
        const soonest = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
        if (dep.departure_date < soonest) throw new AppError("Bookings for this departure have closed.", 409, "closed");

        const occupied = (await client.query<{ n: number }>(
          `select coalesce(sum(pilgrim_count),0)::int as n from bookings where departure_id = $1 and status not in ('cancelled','rejected')`,
          [data.departureId],
        )).rows[0]!.n;
        const left = Math.max(dep.capacity - occupied, 0);
        if (data.members.length > left) {
          throw new AppError(left === 0 ? "This departure is fully booked." : `Only ${left} seat${left === 1 ? "" : "s"} left on this departure.`, 409, "sold_out");
        }

        const total = bookingTotal(dep.price_minor, data.members.length);
        const seq = (await client.query<{ n: number }>("select nextval('booking_ref_seq')::int as n")).rows[0]!.n;
        const reference = `HE-${new Date().getUTCFullYear().toString().slice(2)}-${String(seq).padStart(4, "0")}`;
        const booking = (await client.query<{ id: string }>(
          `insert into bookings (reference, user_id, departure_id, pilgrim_count, room_sharing, total_minor, currency, notes)
           values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
          [reference, user.id, data.departureId, data.members.length, data.roomSharing, total, dep.currency, data.notes ?? null],
        )).rows[0]!;
        for (const [index, member] of data.members.entries()) {
          await client.query(
            `insert into booking_members (booking_id, full_name, relation, gender, date_of_birth, nationality, passport_number, phone, is_lead)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [booking.id, member.fullName, index === 0 ? "Self" : member.relation, member.gender ?? null, member.dateOfBirth ?? null, member.nationality ?? null, member.passportNumber ?? null, member.phone ?? null, index === 0],
          );
        }
        for (const item of buildInstallmentPlan(total, new Date(), dep.departure_date)) {
          await client.query(`insert into installments (booking_id, seq, label, due_date, amount_minor) values ($1,$2,$3,$4,$5)`, [booking.id, item.seq, item.label, item.dueDate, item.amountMinor]);
        }
        await notifyAdmins("New booking awaiting review", `${reference} · ${dep.name} · ${data.members.length} pilgrim(s)`, "/admin/bookings", client);
        await audit(user, "booking.create", "booking", booking.id, { reference, total }, client);
        return { id: booking.id, reference, total, currency: dep.currency, name: dep.name, season: dep.season };
      });

      void sendEmail(
        user.email,
        `We received your booking ${created.reference}`,
        emailLayout("Booking received", `<p>Thank you for choosing <b>${created.name}</b> (${created.season}).</p><p>Reference: <b>${created.reference}</b><br/>Total: <b>${formatMoney(created.total, created.currency)}</b></p><p>Our team will review your details and documents. You will be notified as soon as payment opens.</p>`, { label: "Open my booking", url: `${env.appUrl}/pilgrim/bookings` }),
      );
      return { id: created.id, reference: created.reference };
    }),
  );

export const listMyBookingsFn = createServerFn({ method: "GET" }).handler(
  guard(async (): Promise<BookingSummary[]> => {
    const user = await requireUser("pilgrim");
    const { rows } = await db.query(
      `select b.id, b.reference, b.status, b.total_minor as "totalMinor", b.currency, b.pilgrim_count as "pilgrimCount", b.created_at as "createdAt",
              json_build_object('name', p.name, 'slug', p.slug, 'tier', p.tier, 'imageUrl', p.image_url, 'nights', p.nights, 'hotelSummary', p.hotel_summary) as package,
              json_build_object('id', d.id, 'season', d.season, 'departureDate', d.departure_date, 'returnDate', d.return_date, 'departureCity', d.departure_city) as departure,
              case when g.id is null then null else json_build_object('id', g.id, 'name', g.name) end as "group",
              coalesce((select sum(i.paid_minor) from installments i where i.booking_id = b.id), 0)::int as "paidMinor"
         from bookings b join departures d on d.id = b.departure_id join packages p on p.id = d.package_id
         left join travel_groups g on g.id = b.group_id
        where b.user_id = $1 order by b.created_at desc`,
      [user.id],
    );
    return rows as BookingSummary[];
  }),
);

export const getBookingFn = createServerFn({ method: "GET" })
  .inputValidator(v(z.object({ id: z.uuid() })))
  .handler(guard(async ({ data }) => loadBookingDetail(data.id, await requireUser("pilgrim", "admin"))));

async function ownBooking(bookingId: string, userId: string) {
  const { rows } = await db.query<{ status: string }>("select status from bookings where id = $1 and user_id = $2", [bookingId, userId]);
  if (!rows[0]) throw forbidden();
  return rows[0];
}

export const cancelBookingFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ id: z.uuid() })))
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser("pilgrim");
      const booking = await ownBooking(data.id, user.id);
      if (!["pending_review", "needs_correction", "approved"].includes(booking.status)) {
        throw new AppError("This booking can no longer be cancelled online. Please contact support.", 409);
      }
      const paid = await db.query("select 1 from payments where booking_id = $1 and status = 'succeeded' limit 1", [data.id]);
      if (paid.rows[0]) throw new AppError("A payment has already been made. Please contact support to cancel and arrange a refund.", 409);
      await db.query("update bookings set status = 'cancelled', updated_at = now() where id = $1", [data.id]);
      await audit(user, "booking.cancel", "booking", data.id);
      return { ok: true as const };
    }),
  );

export const resubmitBookingFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ id: z.uuid() })))
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser("pilgrim");
      const booking = await ownBooking(data.id, user.id);
      if (booking.status !== "needs_correction") throw new AppError("Nothing to resubmit for this booking.", 409);
      await db.query("update bookings set status = 'pending_review', updated_at = now() where id = $1", [data.id]);
      await notifyAdmins("Booking resubmitted", "A pilgrim updated their details and resubmitted for review.", "/admin/bookings");
      return { ok: true as const };
    }),
  );

export const addMemberFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ bookingId: z.uuid(), member: memberSchema })))
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser("pilgrim");
      await ownBooking(data.bookingId, user.id);
      await tx(async (client) => {
        const m = data.member;
        await client.query(
          `insert into booking_members (booking_id, full_name, relation, gender, date_of_birth, nationality, passport_number, phone) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [data.bookingId, m.fullName, m.relation, m.gender ?? null, m.dateOfBirth ?? null, m.nationality ?? null, m.passportNumber ?? null, m.phone ?? null],
        );
        await recalc(client, data.bookingId);
      });
      return { ok: true as const };
    }),
  );

export const removeMemberFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ bookingId: z.uuid(), memberId: z.uuid() })))
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser("pilgrim");
      await ownBooking(data.bookingId, user.id);
      await tx(async (client) => {
        const member = await client.query<{ is_lead: boolean }>("select is_lead from booking_members where id = $1 and booking_id = $2", [data.memberId, data.bookingId]);
        if (!member.rows[0]) throw notFound("Traveller");
        if (member.rows[0].is_lead) throw new AppError("The lead traveller cannot be removed.", 400);
        await client.query("delete from booking_members where id = $1", [data.memberId]);
        await recalc(client, data.bookingId);
      });
      return { ok: true as const };
    }),
  );

export const updateMemberFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ bookingId: z.uuid(), memberId: z.uuid(), member: memberSchema })))
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser("pilgrim");
      const booking = await ownBooking(data.bookingId, user.id);
      if (["cancelled", "rejected"].includes(booking.status)) throw new AppError("This booking is closed.", 409);
      const m = data.member;
      const { rowCount } = await db.query(
        `update booking_members set full_name=$3, relation=case when is_lead then relation else $4 end, gender=$5, date_of_birth=$6, nationality=$7, passport_number=$8, phone=$9
          where id=$1 and booking_id=$2`,
        [data.memberId, data.bookingId, m.fullName, m.relation, m.gender ?? null, m.dateOfBirth ?? null, m.nationality ?? null, m.passportNumber ?? null, m.phone ?? null],
      );
      if (!rowCount) throw notFound("Traveller");
      return { ok: true as const };
    }),
  );

