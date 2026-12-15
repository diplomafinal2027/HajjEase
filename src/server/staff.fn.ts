import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { audit } from "./audit.server";
import { db } from "./db.server";
import { forbidden, guard } from "./errors.server";
import { notifyAdmins, notifyUser } from "./notify.server";
import { requireUser } from "./session.server";
import { v } from "./validate.server";

const staff = () => requireUser("staff");

/** Groups this staff member may see. Every staff query is filtered through this list. */
async function myGroupIds(userId: string): Promise<string[]> {
  const { rows } = await db.query<{ group_id: string }>("select group_id from staff_assignments where staff_user_id = $1", [userId]);
  return rows.map((r) => r.group_id);
}
async function assertGroup(userId: string, groupId: string) {
  if (!(await myGroupIds(userId)).includes(groupId)) throw forbidden();
}

export const staffDashboardFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await staff();
    const ids = await myGroupIds(user.id);
    if (ids.length === 0) return { fullName: user.fullName, groups: [], today: [], totals: { pilgrims: 0, present: 0, attention: 0 } };
    const groups = await db.query(
      `select g.id, g.name, sa.role,
              coalesce((select sum(b.pilgrim_count) from bookings b where b.group_id = g.id and b.status in ('approved','confirmed')),0)::int as pilgrims,
              (select count(*)::int from attendance a where a.group_id = g.id and a.day = current_date and a.status = 'present') as present,
              (select count(*)::int from incidents i where i.group_id = g.id and i.status <> 'resolved') as "openIncidents",
              (select p.name || ' · ' || d.season from departures d join packages p on p.id = d.package_id where d.id = g.departure_id) as label
         from travel_groups g join staff_assignments sa on sa.group_id = g.id where sa.staff_user_id = $1 order by g.name`, [user.id]);
    const today = await db.query(
      `select id, start_time as "startTime", title, location from itinerary_items where group_id = any($1::uuid[]) and day_date = current_date order by start_time nulls first`, [ids]);
    const rows = groups.rows as { pilgrims: number; present: number; openIncidents: number }[];
    return {
      fullName: user.fullName, groups: groups.rows as { id: string; name: string; role: string; pilgrims: number; present: number; openIncidents: number; label: string | null }[],
      today: today.rows as { id: string; startTime: string | null; title: string; location: string | null }[],
      totals: { pilgrims: rows.reduce((s, r) => s + r.pilgrims, 0), present: rows.reduce((s, r) => s + r.present, 0), attention: rows.reduce((s, r) => s + r.openIncidents, 0) },
    };
  }),
);

export const staffPilgrimsFn = createServerFn({ method: "GET" })
  .inputValidator(v(z.object({ groupId: z.uuid().optional(), q: z.string().max(80).optional() })))
  .handler(
    guard(async ({ data }) => {
      const user = await staff();
      let ids = await myGroupIds(user.id);
      if (data.groupId) { await assertGroup(user.id, data.groupId); ids = [data.groupId]; }
      const q = data.q ? `%${data.q.replace(/[%_\\]/g, "\\$&")}%` : "%";
      const { rows } = await db.query(
        `select m.id, m.full_name as "fullName", m.relation, m.phone, m.nationality, b.reference, g.id as "groupId", g.name as "groupName",
                (select r.room_no from room_allocations r where r.booking_id = b.id limit 1) as room,
                pr.emergency_contact_name as "emergencyName", pr.emergency_contact_phone as "emergencyPhone", pr.phone as "leadPhone",
                (select a.status from attendance a where a.member_id = m.id and a.day = current_date) as "todayStatus"
           from booking_members m join bookings b on b.id = m.booking_id join travel_groups g on g.id = b.group_id
           left join profiles pr on pr.user_id = b.user_id
          where b.group_id = any($1::uuid[]) and b.status in ('approved','confirmed') and (m.full_name ilike $2 or b.reference ilike $2)
          order by g.name, b.reference, m.is_lead desc limit 500`,
        [ids, q],
      );
      return rows as { id: string; fullName: string; relation: string; phone: string | null; nationality: string | null; reference: string; groupId: string; groupName: string; room: string | null; emergencyName: string | null; emergencyPhone: string | null; leadPhone: string | null; todayStatus: "present" | "absent" | null }[];
    }),
  );

export const markAttendanceFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ memberId: z.uuid(), status: z.enum(["present", "absent"]) })))
  .handler(
    guard(async ({ data }) => {
      const user = await staff();
      const { rows } = await db.query<{ group_id: string }>(
        `select b.group_id from booking_members m join bookings b on b.id = m.booking_id where m.id = $1 and b.status in ('approved','confirmed')`, [data.memberId]);
      const groupId = rows[0]?.group_id;
      if (!groupId) throw forbidden();
      await assertGroup(user.id, groupId);
      await db.query(
        `insert into attendance (group_id, member_id, day, status, marked_by) values ($1,$2,current_date,$3,$4)
         on conflict (group_id, member_id, day) do update set status = excluded.status, marked_by = excluded.marked_by, marked_at = now()`,
        [groupId, data.memberId, data.status, user.id],
      );
      return { ok: true as const };
    }),
  );

export const staffItineraryFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await staff();
    const ids = await myGroupIds(user.id);
    const { rows } = await db.query(
      `select i.id, i.day_date as "dayDate", i.start_time as "startTime", i.title, i.location, i.notes, g.name as "groupName"
         from itinerary_items i join travel_groups g on g.id = i.group_id where i.group_id = any($1::uuid[]) order by i.day_date, i.start_time nulls first`, [ids]);
    return rows as { id: string; dayDate: string; startTime: string | null; title: string; location: string | null; notes: string | null; groupName: string }[];
  }),
);

export const staffAnnouncementsFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await staff();
    const ids = await myGroupIds(user.id);
    const { rows } = await db.query(
      `select a.id, a.title, a.body, a.created_at as "createdAt", coalesce(g.name,'Everyone') as audience from announcements a left join travel_groups g on g.id = a.group_id
        where a.group_id is null or a.group_id = any($1::uuid[]) order by a.created_at desc limit 100`, [ids]);
    return { items: rows as { id: string; title: string; body: string; createdAt: string; audience: string }[], groups: (await db.query<{ id: string; name: string }>("select id, name from travel_groups where id = any($1::uuid[]) order by name", [ids])).rows };
  }),
);

export const postAnnouncementFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ groupId: z.uuid(), title: z.string().trim().min(3).max(120), body: z.string().trim().min(3).max(1000) })))
  .handler(
    guard(async ({ data }) => {
      const user = await staff();
      await assertGroup(user.id, data.groupId);
      await db.query("insert into announcements (group_id, title, body, created_by) values ($1,$2,$3,$4)", [data.groupId, data.title, data.body, user.id]);
      const { rows } = await db.query<{ user_id: string }>(`select distinct user_id from bookings where group_id = $1 and status in ('approved','confirmed')`, [data.groupId]);
      for (const r of rows) await notifyUser(r.user_id, data.title, data.body, { type: "announcement" });
      await audit(user, "announcement.send", "announcement", undefined, { groupId: data.groupId, recipients: rows.length });
      return { recipients: rows.length };
    }),
  );

export const staffEmergencyFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await staff();
    const agency = (await db.query<{ value: { name?: string; phone?: string; emergencyPhone?: string; email?: string } }>("select value from settings where key = 'agency'")).rows[0]?.value ?? {};
    const leaders = await db.query(
      `select p.full_name as "fullName", p.phone, g.name as "groupName" from staff_assignments sa join profiles p on p.user_id = sa.staff_user_id join travel_groups g on g.id = sa.group_id
        where sa.group_id in (select group_id from staff_assignments where staff_user_id = $1) order by g.name`, [user.id]);
    return { agency: { name: agency.name ?? "Agency", phone: agency.phone ?? "", emergencyPhone: agency.emergencyPhone ?? "", email: agency.email ?? "" }, team: leaders.rows as { fullName: string; phone: string | null; groupName: string }[] };
  }),
);

export const listIncidentsFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await staff();
    const ids = await myGroupIds(user.id);
    const { rows } = await db.query(
      `select i.id, i.category, i.details, i.status, i.member_ref as "memberRef", i.created_at as "createdAt", g.name as "groupName"
         from incidents i left join travel_groups g on g.id = i.group_id where i.group_id = any($1::uuid[]) or i.reported_by = $2 order by i.created_at desc limit 100`, [ids, user.id]);
    return { items: rows as { id: string; category: string; details: string; status: string; memberRef: string | null; createdAt: string; groupName: string | null }[], groups: (await db.query<{ id: string; name: string }>("select id, name from travel_groups where id = any($1::uuid[]) order by name", [ids])).rows };
  }),
);

export const createIncidentFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ groupId: z.uuid(), category: z.enum(["Health and wellbeing", "Travel disruption", "Lost item", "Other"]), memberRef: z.string().trim().max(60).optional(), details: z.string().trim().min(5, "Describe what happened.").max(2000) })))
  .handler(
    guard(async ({ data }) => {
      const user = await staff();
      await assertGroup(user.id, data.groupId);
      const { rows } = await db.query<{ id: string }>(
        "insert into incidents (group_id, member_ref, category, details, reported_by) values ($1,$2,$3,$4,$5) returning id", [data.groupId, data.memberRef || null, data.category, data.details, user.id]);
      await notifyAdmins(`Incident reported: ${data.category}`, data.details.slice(0, 140), "/admin/dashboard");
      await audit(user, "incident.create", "incident", rows[0]!.id);
      return { id: rows[0]!.id };
    }),
  );

