import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { OCCUPIED_SQL } from "./booking.server";
import { db } from "./db.server";
import { guard, notFound } from "./errors.server";
import { convertCurrencyMinor } from "../lib/format";
import { v } from "./validate.server";
import type { PackageCardData, PackageDetailData } from "../lib/types";

const cardSelect = `
  p.id, p.slug, p.name, p.tier, p.tagline, p.price_minor as "priceMinor", p.currency, p.nights,
  p.hotel_category as "hotelCategory", p.hotel_summary as "hotelSummary", p.image_url as "imageUrl",
  (select min(d.departure_date) from departures d where d.package_id = p.id and d.is_active and d.departure_date > current_date) as "nextDeparture",
  coalesce((select sum(greatest(d.capacity - ${OCCUPIED_SQL("d")}, 0)) from departures d
             where d.package_id = p.id and d.is_active and d.departure_date > current_date), 0)::int as "seatsLeft"`;

export const listPackagesFn = createServerFn({ method: "GET" }).handler(
  guard(async (): Promise<PackageCardData[]> => {
    const { rows } = await db.query(`select ${cardSelect} from packages p where p.is_active`);
    return (rows as PackageCardData[]).sort(
      (a, b) => convertCurrencyMinor(a.priceMinor, a.currency, "INR") - convertCurrencyMinor(b.priceMinor, b.currency, "INR"),
    );
  }),
);

export const getPackageFn = createServerFn({ method: "GET" })
  .inputValidator(v(z.object({ slug: z.string().min(1).max(80) })))
  .handler(
    guard(async ({ data }): Promise<PackageDetailData> => {
      const { rows } = await db.query(`select ${cardSelect}, p.description, p.inclusions from packages p where p.is_active and p.slug = $1`, [data.slug]);
      if (!rows[0]) throw notFound("Package");
      const deps = await db.query(
        `select d.id, d.season, d.departure_date as "departureDate", d.return_date as "returnDate", d.departure_city as "departureCity",
                d.capacity, greatest(d.capacity - ${OCCUPIED_SQL("d")}, 0) as "seatsLeft"
           from departures d where d.package_id = $1 and d.is_active and d.departure_date > current_date order by d.departure_date`,
        [rows[0].id],
      );
      return { ...(rows[0] as PackageCardData), description: rows[0].description, inclusions: rows[0].inclusions, departures: deps.rows } as PackageDetailData;
    }),
  );

export const getAgencyInfoFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const { rows } = await db.query<{ value: { name?: string; email?: string; phone?: string; address?: string } }>("select value from settings where key = 'agency'");
    const value = rows[0]?.value ?? {};
    return { name: value.name ?? "HajjEase", email: value.email ?? "", phone: value.phone ?? "", address: value.address ?? "" };
  }),
);
