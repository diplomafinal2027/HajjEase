import { z } from "zod";

import { db } from "./db.server";
import { AppError } from "./errors.server";
import { ENTITIES, type EntityKey, type Field } from "../lib/admin-entities";

// Read queries. Aliases match field names so rows can pre-fill the edit form.
export const LIST_SQL: Record<EntityKey, string> = {
  packages: `select p.id, p.name, p.tier, p.price_minor / 100.0 as price, p.currency, p.nights, p.hotel_category as "hotelCategory", p.hotel_summary as "hotelSummary",
                    p.tagline, p.description, p.image_url as "imageUrl", p.inclusions, p.is_active as "isActive",
                    (select count(*)::int from departures d where d.package_id = p.id) as departures
               from packages p order by p.name`,
  departures: `select d.id, d.package_id as "packageId", p.name as "packageName", d.season, d.departure_date as "departureDate", d.return_date as "returnDate",
                      d.departure_city as "departureCity", d.capacity, d.is_active as "isActive",
                      greatest(d.capacity - coalesce((select sum(b.pilgrim_count) from bookings b where b.departure_id = d.id and b.status not in ('cancelled','rejected')),0),0)::int as "seatsLeft"
                 from departures d join packages p on p.id = d.package_id order by d.departure_date, p.price_minor`,
  hotels: `select h.id, h.name, h.city, h.stars, h.distance_m as "distanceM", h.rooms_total as "roomsTotal", h.address,
                  (select count(*)::int from room_allocations r where r.hotel_id = h.id) as allocated
             from hotels h order by h.city, h.name`,
  rooms: `select r.id, r.hotel_id as "hotelId", r.booking_id as "bookingId", r.room_no as "roomNo", r.check_in as "checkIn", r.check_out as "checkOut",
                 h.name as "hotelName", b.reference as "bookingRef",
                 (select m.full_name from booking_members m where m.booking_id = b.id and m.is_lead limit 1) as "leadName"
            from room_allocations r join hotels h on h.id = r.hotel_id join bookings b on b.id = r.booking_id order by r.created_at desc`,
  transport: `select t.id, t.group_id as "groupId", g.name as "groupName", t.kind, t.provider, t.route,
                     to_char(t.departs_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI') as "departsAt", t.capacity, t.notes
                from transports t left join travel_groups g on g.id = t.group_id order by t.departs_at nulls last, t.created_at desc`,
  groups: `select g.id, g.name, g.departure_id as "departureId", g.capacity, g.notes,
                  (select p.name || ' · ' || d.season from departures d join packages p on p.id = d.package_id where d.id = g.departure_id) as "departureLabel",
                  coalesce((select sum(b.pilgrim_count) from bookings b where b.group_id = g.id and b.status not in ('cancelled','rejected')),0)::int as pilgrims,
                  coalesce((select string_agg(pr.full_name, ', ') from staff_assignments sa join profiles pr on pr.user_id = sa.staff_user_id where sa.group_id = g.id), '—') as leaders
             from travel_groups g order by g.created_at desc`,
  itinerary: `select i.id, i.group_id as "groupId", i.departure_id as "departureId", i.day_date as "dayDate", i.start_time as "startTime", i.title, i.location, i.notes,
                     coalesce(g.name, (select p.name || ' · ' || d.season from departures d join packages p on p.id = d.package_id where d.id = i.departure_id), '—') as scope
                from itinerary_items i left join travel_groups g on g.id = i.group_id order by i.day_date desc, i.start_time nulls first`,
};

function fieldSchema(field: Field): z.ZodType {
  const optional = <T extends z.ZodType>(schema: T) => (field.required ? schema : z.union([z.literal("").transform(() => null), z.null(), schema]));
  switch (field.type) {
    case "text": return optional(z.string().trim().min(1, `${field.label} is required.`).max(300));
    case "textarea": return optional(z.string().trim().min(1).max(4000));
    case "number": return optional(z.coerce.number().int(`${field.label} must be a whole number.`).min(0).max(1_000_000));
    case "money": return optional(z.coerce.number().min(0).max(10_000_000).transform((n) => Math.round(n * 100)));
    case "select": return optional(z.enum(field.options as [string, ...string[]], { error: `Choose ${field.label.toLowerCase()}.` }));
    case "lookup": return optional(z.uuid(`Choose ${field.label.toLowerCase()}.`));
    case "date": return optional(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `${field.label}: use a valid date.`));
    case "time": return optional(z.string().regex(/^\d{2}:\d{2}$/, `${field.label}: use HH:MM.`));
    case "datetime": return optional(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, `${field.label}: use a valid date and time.`).transform((s) => `${s}:00Z`));
    case "checkbox": return z.boolean().default(Boolean(field.default));
    case "lines": return z.array(z.string().trim().max(200)).transform((lines) => lines.filter(Boolean)).default([]);
  }
}

export function parseEntityValues(entity: EntityKey, values: unknown) {
  const meta = ENTITIES[entity];
  const shape: Record<string, z.ZodType> = {};
  for (const field of meta.fields) shape[field.name] = fieldSchema(field);
  const result = z.object(shape).safeParse(values);
  if (!result.success) {
    const issue = result.error.issues[0]!;
    const label = meta.fields.find((f) => f.name === issue.path[0])?.label;
    throw new AppError(issue.message.startsWith("Invalid") && label ? `${label}: invalid value.` : issue.message, 400, "invalid_input");
  }
  return result.data as Record<string, unknown>;
}

const slugify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

export async function saveEntity(entity: EntityKey, id: string | undefined, values: Record<string, unknown>) {
  const meta = ENTITIES[entity];
  const cols = meta.fields.map((f) => f.col); // whitelist: only registered columns are ever written
  const params = meta.fields.map((f) => values[f.name] ?? null);
  if (entity === "itinerary" && !values["groupId"] && !values["departureId"]) throw new AppError("Choose a travel group or a departure.", 400);
  if (entity === "departures" && String(values["returnDate"]) <= String(values["departureDate"])) throw new AppError("Return date must be after the departure date.", 400);
  try {
    if (id) {
      const set = cols.map((c, i) => `${c} = $${i + 2}`).join(", ");
      const { rows } = await db.query<{ id: string }>(`update ${meta.table} set ${set} where id = $1 returning id`, [id, ...params]);
      if (!rows[0]) throw new AppError("Record not found.", 404);
      return rows[0].id;
    }
    if (entity === "packages") {
      cols.push("slug");
      params.push(`${slugify(String(values["name"]))}-${Math.random().toString(36).slice(2, 6)}`);
    }
    const placeholders = cols.map((_, i) => `$${i + 1}`).join(", ");
    const { rows } = await db.query<{ id: string }>(`insert into ${meta.table} (${cols.join(", ")}) values (${placeholders}) returning id`, params);
    return rows[0]!.id;
  } catch (error) {
    if (error instanceof AppError) throw error;
    const code = (error as { code?: string }).code;
    if (code === "23505") throw new AppError("That already exists.", 409);
    if (code === "23514") throw new AppError("One of the values is out of range.", 400);
    throw error;
  }
}

export async function deleteEntity(entity: EntityKey, id: string) {
  const meta = ENTITIES[entity];
  if (!meta.canDelete) throw new AppError("This record cannot be deleted. Deactivate it instead.", 400);
  try {
    await db.query(`delete from ${meta.table} where id = $1`, [id]);
  } catch (error) {
    if ((error as { code?: string }).code === "23503") throw new AppError("It is still in use, so it cannot be deleted.", 409);
    throw error;
  }
}
