import { createServerFn } from "@tanstack/react-start";
import QRCode from "qrcode";
import { z } from "zod";

import { loadBookingDetail } from "./booking.server";
import { notifyAdmins } from "./notify.server";
import { db } from "./db.server";
import { AppError, guard } from "./errors.server";
import { signValue, rateLimit } from "./security.server";
import { requireUser } from "./session.server";
import { v } from "./validate.server";
import { REQUIRED_DOCUMENT_TYPES } from "../lib/booking-rules";
import type { BookingDetail } from "../lib/types";

export type ItineraryItem = { id: string; dayDate: string; startTime: string | null; title: string; location: string | null; notes: string | null };

export function documentProgress(booking: Pick<BookingDetail, "members" | "documents">) {
  const required = booking.members.length * REQUIRED_DOCUMENT_TYPES.length;
  let ready = 0;
  for (const member of booking.members) {
    for (const type of REQUIRED_DOCUMENT_TYPES) {
      if (booking.documents.some((d) => d.memberId === member.id && d.type === type && d.status === "approved")) ready += 1;
    }
  }
  const attention = booking.documents.filter((d) => d.status === "needs_correction").length;
  return { ready, required, attention };
}

async function itineraryFor(booking: { group: { id: string } | null; departure: { id: string } }): Promise<ItineraryItem[]> {
  const { rows } = await db.query(
    `select id, day_date as "dayDate", start_time as "startTime", title, location, notes from itinerary_items
      where ($1::uuid is not null and group_id = $1) or departure_id = $2 order by day_date, start_time nulls first`,
    [booking.group?.id ?? null, booking.departure.id],
  );
  return rows as ItineraryItem[];
}

/** The booking the dashboard focuses on: most recent one that is still alive. */
async function primaryBookingId(userId: string) {
  const { rows } = await db.query<{ id: string }>(
    `select id from bookings where user_id = $1
      order by (status in ('cancelled','rejected')) asc, created_at desc limit 1`,
    [userId],
  );
  return rows[0]?.id ?? null;
}

export const pilgrimOverviewFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await requireUser("pilgrim");
    const id = await primaryBookingId(user.id);
    const unread = (await db.query<{ n: number }>("select count(*)::int as n from notifications where user_id = $1 and read_at is null", [user.id])).rows[0]!.n;
    if (!id) return { fullName: user.fullName, emailVerified: user.emailVerified, booking: null, unread, docs: { ready: 0, required: 0, attention: 0 }, milestones: [] as { date: string; title: string; copy: string }[] };
    const booking = await loadBookingDetail(id, user);
    const itinerary = await itineraryFor(booking);
    const today = new Date().toISOString().slice(0, 10);
    const milestones = [
      ...booking.installments.filter((i) => i.view !== "paid").map((i) => ({ date: i.dueDate, title: i.label, copy: "Payment due" })),
      ...itinerary.filter((i) => i.dayDate >= today).map((i) => ({ date: i.dayDate, title: i.title, copy: i.location ?? "" })),
    ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
    return { fullName: user.fullName, emailVerified: user.emailVerified, booking, unread, docs: documentProgress(booking), milestones };
  }),
);

export const myPaymentsFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await requireUser("pilgrim");
    const { rows } = await db.query(
      `select b.id, b.reference, b.status, b.total_minor as "totalMinor", b.currency,
              coalesce((select json_agg(json_build_object('id', i.id, 'seq', i.seq, 'label', i.label, 'dueDate', i.due_date, 'amountMinor', i.amount_minor, 'paidMinor', i.paid_minor, 'status', i.status) order by i.seq) from installments i where i.booking_id = b.id), '[]') as installments,
              coalesce((select json_agg(json_build_object('id', p.id, 'amountMinor', p.amount_minor, 'currency', p.currency, 'method', p.method, 'gateway', p.gateway, 'status', p.status, 'receiptNo', p.receipt_no, 'paidAt', p.paid_at, 'createdAt', p.created_at) order by p.created_at desc) from payments p where p.booking_id = b.id and p.status <> 'created'), '[]') as payments
         from bookings b where b.user_id = $1 and b.status not in ('cancelled','rejected') order by b.created_at desc`,
      [user.id],
    );
    return rows;
  }),
);

export const myDocumentsFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await requireUser("pilgrim");
    const id = await primaryBookingId(user.id);
    if (!id) return { booking: null };
    const booking = await loadBookingDetail(id, user);
    return { booking, progress: documentProgress(booking) };
  }),
);

export const myItineraryFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await requireUser("pilgrim");
    const id = await primaryBookingId(user.id);
    if (!id) return { items: [] as ItineraryItem[], group: null as string | null, season: null as string | null };
    const booking = await loadBookingDetail(id, user);
    return { items: await itineraryFor(booking), group: booking.group?.name ?? null, season: `${booking.departure.season} · ${booking.package.name}` };
  }),
);

export const pilgrimIdFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await requireUser("pilgrim");
    const id = await primaryBookingId(user.id);
    if (!id) return null;
    const booking = await loadBookingDetail(id, user);
    if (!["approved", "confirmed"].includes(booking.status)) return { reference: booking.reference, status: booking.status, cards: [] as never[] };
    const leader = booking.group
      ? (await db.query<{ full_name: string }>(
          `select p.full_name from staff_assignments sa join profiles p on p.user_id = sa.staff_user_id where sa.group_id = $1 order by (sa.role = 'leader') desc limit 1`,
          [booking.group.id],
        )).rows[0]?.full_name ?? null
      : null;
    const profile = (await db.query<{ emergency_contact_name: string | null; emergency_contact_phone: string | null }>("select emergency_contact_name, emergency_contact_phone from profiles where user_id = $1", [user.id])).rows[0];
    const cards = await Promise.all(
      booking.members.map(async (member) => {
        const payload = `HAJJEASE|${booking.reference}|${member.id.slice(0, 8)}`;
        const code = `${payload}|${signValue(payload).slice(0, 10)}`;
        return { memberId: member.id, name: member.fullName, qrSvg: await QRCode.toString(code, { type: "svg", margin: 1, width: 160, color: { dark: "#0f3d2e", light: "#0000" } }) };
      }),
    );
    return { reference: booking.reference, status: booking.status, group: booking.group?.name ?? null, leader, emergency: profile?.emergency_contact_name ? `${profile.emergency_contact_name}${profile.emergency_contact_phone ? ` · ${profile.emergency_contact_phone}` : ""}` : null, season: booking.departure.season, cards };
  }),
);

export const myNotificationsFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await requireUser();
    const { rows } = await db.query(
      `select id, type, title, body, link, read_at as "readAt", created_at as "createdAt" from notifications where user_id = $1 order by created_at desc limit 60`, [user.id]);
    return rows as { id: string; type: string; title: string; body: string; link: string | null; readAt: string | null; createdAt: string }[];
  }),
);

export const unreadCountFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await requireUser();
    return (await db.query<{ n: number }>("select count(*)::int as n from notifications where user_id = $1 and read_at is null", [user.id])).rows[0]!.n;
  }),
);

export const markNotificationsReadFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ id: z.uuid().optional() })))
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser();
      await db.query("update notifications set read_at = now() where user_id = $1 and read_at is null and ($2::uuid is null or id = $2)", [user.id, data.id ?? null]);
      return { ok: true as const };
    }),
  );

export const myTicketsFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await requireUser("pilgrim");
    const { rows } = await db.query(
      `select id, topic, subject, message, status, reply, created_at as "createdAt" from support_tickets where user_id = $1 order by created_at desc`, [user.id]);
    return rows as { id: string; topic: string; subject: string; message: string; status: string; reply: string | null; createdAt: string }[];
  }),
);

export const createTicketFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ topic: z.enum(["Booking & packages", "Documents", "Payments", "Travel day", "Other"]), subject: z.string().trim().min(3).max(140), message: z.string().trim().min(5).max(2000) })))
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser("pilgrim");
      if (!(await rateLimit(`ticket:${user.id}`, 8, 3600))) throw new AppError("You've sent several requests recently. Please wait before sending another.", 429);
      await db.query("insert into support_tickets (user_id, topic, subject, message) values ($1,$2,$3,$4)", [user.id, data.topic, data.subject, data.message]);
      
      await notifyAdmins("New support request", `${user.fullName}: ${data.subject}`, "/admin/support");
      return { ok: true as const };
    }),
  );
