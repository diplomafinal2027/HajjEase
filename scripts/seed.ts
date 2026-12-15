/**
 * Seeds reference data (packages, departures, hotels) and the first administrator.
 *   npm run db:seed              -> catalogue + admin account
 *   npm run db:seed -- --demo    -> also a demo staff account, group and itinerary (development)
 * Safe to re-run: existing rows are left untouched.
 */
import { randomBytes } from "node:crypto";

import { db, closePool, tx } from "../src/server/db.server";
import { hashPassword } from "../src/server/security.server";

const demo = process.argv.includes("--demo");

const packages = [
  { slug: "rahmah", name: "Rahmah Essentials", tier: "Economy", priceUsd: 5490, nights: 18, hotel: "4-star", summary: "4-star stays · 850m to Haram", tagline: "Thoughtful essentials", image: "/hajj-ease-kaaba.jpg", capacity: 40 },
  { slug: "safa", name: "Safa Comfort", tier: "Standard", priceUsd: 6890, nights: 21, hotel: "4-star", summary: "4-star stays · 550m to Haram", tagline: "Most chosen", image: "/hajj-ease-madinah.jpg", capacity: 36 },
  { slug: "noor", name: "Noor Premium", tier: "Premium", priceUsd: 8990, nights: 24, hotel: "5-star", summary: "5-star stays · 350m to Haram", tagline: "More time to rest", image: "/hajj-ease-hotel.jpg", capacity: 30 },
  { slug: "ihsan", name: "Ihsan Signature", tier: "VIP", priceUsd: 12600, nights: 28, hotel: "5-star", summary: "5-star stays · closest available rooms", tagline: "An exceptional stay", image: "/hajj-ease-kaaba.jpg", capacity: 20 },
];
const inclusions = [
  "Return international flights",
  "Airport and intercity transfers",
  "Hotel accommodation in Makkah and Madinah",
  "Selected meals and group guidance",
  "Pre-departure preparation session",
];

async function ensureUser(email: string, role: "admin" | "staff" | "pilgrim", fullName: string, password: string) {
  const existing = await db.query<{ id: string }>("select id from users where lower(email) = lower($1)", [email]);
  if (existing.rows[0]) return { id: existing.rows[0].id, created: false };
  const hash = await hashPassword(password);
  const id = await tx(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `insert into users (email, password_hash, role, email_verified_at) values ($1,$2,$3, now()) returning id`,
      [email.toLowerCase(), hash, role],
    );
    await client.query("insert into profiles (user_id, full_name) values ($1,$2)", [rows[0]!.id, fullName]);
    return rows[0]!.id;
  });
  return { id, created: true };
}

async function main() {
  for (const p of packages) {
    const { rows } = await db.query<{ id: string }>(
      `insert into packages (slug, name, tier, tagline, description, price_minor, currency, nights, hotel_category, hotel_summary, image_url, inclusions)
       values ($1,$2,$3,$4,$5,$6,'INR',$7,$8,$9,$10,$11) on conflict (slug) do nothing returning id`,
      [p.slug, p.name, p.tier, p.tagline,
        "A considered pilgrimage experience with comfortable stays in Makkah and Madinah, dependable group transport, and a clear day-by-day plan to help you travel with greater peace of mind.",
        p.priceUsd * 9201, p.nights, p.hotel, p.summary, p.image, inclusions],
    );
    if (rows[0]) {
      await db.query(
        `insert into departures (package_id, season, departure_date, return_date, capacity) values
           ($1,'Hajj 2027','2027-05-12',('2027-05-12'::date + $2::int),$3),
           ($1,'Hajj 2028','2028-05-01',('2028-05-01'::date + $2::int),$3)`,
        [rows[0].id, p.nights, p.capacity],
      );
    }
  }
  const hotelCount = (await db.query<{ n: number }>("select count(*)::int as n from hotels")).rows[0]!.n;
  if (hotelCount === 0) {
    await db.query(`insert into hotels (name, city, stars, distance_m, rooms_total) values
      ('Al Safwah Residence','Makkah',4,850,120),('Dar Al Noor Hotel','Makkah',5,350,90),
      ('Taiba Gardens Hotel','Madinah',4,550,100),('Anwar Al Madinah','Madinah',5,200,70)`);
  }
  await db.query(
    `insert into settings (key, value) values ('agency', $1::jsonb) on conflict (key) do nothing`,
    [JSON.stringify({ name: "HajjEase", email: "", phone: "", address: "", emergencyPhone: "" })],
  );

  const adminEmail = (process.env["ADMIN_EMAIL"] ?? "admin@hajjease.local").toLowerCase();
  const adminPassword = process.env["ADMIN_PASSWORD"] ?? randomBytes(9).toString("base64url");
  if (adminPassword.length < 8 || !/[A-Za-z]/.test(adminPassword) || !/\d/.test(adminPassword)) {
    throw new Error("ADMIN_PASSWORD must be at least 8 characters with a letter and a number. If it contains #, wrap it in double quotes in .env.");
  }
  const admin = await ensureUser(adminEmail, "admin", "Agency Administrator", adminPassword);
  if (admin.created) {
    console.log(`\n✔ Admin account created\n   email:    ${adminEmail}\n   password: ${process.env["ADMIN_PASSWORD"] ? "(from ADMIN_PASSWORD)" : adminPassword}\n   Change this password after first sign-in (Forgot password flow).\n`);
  } else console.log(`Admin ${adminEmail} already exists.`);

  if (demo) {
    const staff = await ensureUser("staff@hajjease.local", "staff", "Omar Malik", "Staff#12345");
    const pilgrim = await ensureUser("pilgrim@hajjease.local", "pilgrim", "Ayesha Khan", "Pilgrim#12345");
    const dep = (await db.query<{ id: string }>(
      `select d.id from departures d join packages p on p.id = d.package_id where p.slug = 'safa' and d.season = 'Hajj 2027'`,
    )).rows[0];
    if (dep && staff.created) {
      const group = (await db.query<{ id: string }>(
        `insert into travel_groups (name, departure_id, capacity) values ('Group 18', $1, 40) returning id`, [dep.id],
      )).rows[0]!;
      await db.query(`insert into staff_assignments (staff_user_id, group_id, role) values ($1,$2,'leader')`, [staff.id, group.id]);
      await db.query(
        `insert into itinerary_items (group_id, day_date, start_time, title, location, notes) values
          ($1,'2027-05-12','09:00','Depart for Jeddah','Airport','Group meeting at departures hall'),
          ($1,'2027-05-13','14:00','Arrive in Makkah','Hotel','Transfer, check in and rest'),
          ($1,'2027-05-20','06:00','Travel to Mina','Group transport','Follow your leader''s instructions'),
          ($1,'2027-06-02','10:00','Continue to Madinah','Intercity transfer','Group 18 coach'),
          ($1,'2027-06-02','08:30','Group breakfast','Lobby','Meet as one group')`, [group.id]);
    }
    console.log(`Demo accounts: staff@hajjease.local / Staff#12345 · pilgrim@hajjease.local / Pilgrim#12345 (${pilgrim.created ? "created" : "existing"})`);
  }
}

main()
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(() => closePool());
