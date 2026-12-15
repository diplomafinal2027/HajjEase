import { db, type Db } from "./db.server";
import { forbidden, notFound } from "./errors.server";
import type { SessionUser } from "./session.server";
import { installmentView } from "../lib/booking-rules";
import type { BookingDetail } from "../lib/types";

/** SQL fragment: seats taken on a departure by bookings that still hold seats. */
export const OCCUPIED_SQL = (alias = "d") => `coalesce((select sum(b.pilgrim_count) from bookings b where b.departure_id = ${alias}.id and b.status not in ('cancelled','rejected')), 0)::int`;

export async function loadBookingDetail(bookingId: string, viewer: Pick<SessionUser, "id" | "role">, client: Db = db): Promise<BookingDetail> {
  const { rows } = await client.query(
    `select b.id, b.reference, b.status, b.admin_note as "adminNote", b.room_sharing as "roomSharing", b.total_minor as "totalMinor",
            b.currency, b.pilgrim_count as "pilgrimCount", b.created_at as "createdAt", b.user_id as "userId",
            p.name as "pkgName", p.slug as "pkgSlug", p.tier as "pkgTier", p.image_url as "pkgImage", p.nights as "pkgNights", p.hotel_summary as "pkgHotel",
            d.id as "depId", d.season, d.departure_date as "departureDate", d.return_date as "returnDate", d.departure_city as "departureCity",
            g.id as "groupId", g.name as "groupName"
       from bookings b
       join departures d on d.id = b.departure_id
       join packages p on p.id = d.package_id
       left join travel_groups g on g.id = b.group_id
      where b.id = $1`,
    [bookingId],
  );
  const b = rows[0];
  if (!b) throw notFound("Booking");
  if (viewer.role === "pilgrim" && b.userId !== viewer.id) throw forbidden();
  if (viewer.role === "staff") throw forbidden();

  const [members, installments, documents, payments] = await Promise.all([
    client.query(
      `select id, full_name as "fullName", relation, gender, date_of_birth as "dateOfBirth", nationality,
              passport_number as "passportNumber", phone, is_lead as "isLead"
         from booking_members where booking_id = $1 order by is_lead desc, created_at`, [bookingId]),
    client.query(
      `select id, seq, label, due_date as "dueDate", amount_minor as "amountMinor", paid_minor as "paidMinor", status
         from installments where booking_id = $1 order by seq`, [bookingId]),
    client.query(
      `select d.id, d.type, d.member_id as "memberId", m.full_name as "memberName", d.original_name as "originalName",
              d.size_bytes as "sizeBytes", d.status, d.review_note as "reviewNote", d.created_at as "createdAt"
         from documents d left join booking_members m on m.id = d.member_id
        where d.booking_id = $1 order by d.created_at desc`, [bookingId]),
    client.query(
      `select p.id, p.amount_minor as "amountMinor", p.currency, p.method, p.gateway, p.status, p.receipt_no as "receiptNo",
              p.paid_at as "paidAt", p.created_at as "createdAt", i.label as "installmentLabel"
         from payments p left join installments i on i.id = p.installment_id
        where p.booking_id = $1 and p.status <> 'created' order by p.created_at desc`, [bookingId]),
  ]);

  const installmentsView = installments.rows.map((row) => ({ ...row, view: installmentView(row) }));
  const paidMinor = installments.rows.reduce((sum, row) => sum + row.paidMinor, 0);
  return {
    id: b.id, reference: b.reference, status: b.status, adminNote: b.adminNote, roomSharing: b.roomSharing,
    totalMinor: b.totalMinor, currency: b.currency, pilgrimCount: b.pilgrimCount, createdAt: b.createdAt,
    package: { name: b.pkgName, slug: b.pkgSlug, tier: b.pkgTier, imageUrl: b.pkgImage, nights: b.pkgNights, hotelSummary: b.pkgHotel },
    departure: { id: b.depId, season: b.season, departureDate: b.departureDate, returnDate: b.returnDate, departureCity: b.departureCity },
    group: b.groupId ? { id: b.groupId, name: b.groupName } : null,
    members: members.rows, installments: installmentsView, documents: documents.rows, payments: payments.rows,
    paidMinor, balanceMinor: Math.max(b.totalMinor - paidMinor, 0),
  };
}
