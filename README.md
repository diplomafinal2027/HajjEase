# HajjEase

A full-stack Hajj booking and pilgrim-management platform.

- **Public site**: home, Hajj packages (from the database), package details, about, contact.
- **Pilgrim portal**: register/sign in, book a package with family members, upload documents, track approval, pay the advance and installments, itinerary, digital pilgrim ID (QR), notifications, support tickets, profile.
- **Admin portal**: dashboard, packages, departures, hotels, rooms, transport, travel groups, itinerary, bookings review/approval, document verification, payments, installments, refunds, announcements, support, reports (CSV), staff management, settings, audit log.
- **Staff portal**: assigned groups only – pilgrim directory, attendance, itinerary, announcements, incident reports, emergency contacts.

## Tech stack
TanStack Start + React 19 + Tailwind v4 · TanStack server functions as the API · PostgreSQL (`pg`) · custom session auth (scrypt, HttpOnly cookie, DB-backed sessions) · role-based access (pilgrim / staff / admin) · Razorpay (payments) · Resend (e-mail) · private document storage (local disk or Supabase Storage).

## Quick start
Requirements: Node 20+ and PostgreSQL 14+ (or Docker).

```bash
npm install
cp .env.example .env          # then edit it – see below
docker compose up -d          # optional: local Postgres matching the default DATABASE_URL
npm run db:setup              # runs migrations + seeds packages, hotels and the admin user
npm run dev                   # http://localhost:3000
```

Set at least `DATABASE_URL`, `APP_URL`, `APP_SECRET` (32+ random chars) and `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env`.
If the admin password contains `#`, wrap it in double quotes. Sign in at `/login` with the admin account to manage everything.
`npm run db:seed -- --demo` additionally creates sample staff and pilgrim accounts (`staff@hajjease.local`, `pilgrim@hajjease.local`) – **development only**.

Package prices default to INR. The catalogue displays approximate INR, USD, and SAR equivalents using fixed rates of 1 USD = 92.01 INR and 1 USD = 3.75 SAR. Admins can choose a package's base currency; checkout uses that base currency. Existing USD package prices are converted to INR by the currency migration, while existing bookings and payments retain their recorded currency.

## Production
```bash
npm run build
NODE_ENV=production npm start   # runs .output/server/index.mjs
```
- Set a strong `APP_SECRET`, your real `APP_URL` (https), and `DATABASE_SSL=true` for hosted databases such as Supabase.
- `pg` and `qrcode` are loaded from `node_modules` at runtime, so run `npm install --omit=dev` on the server (or deploy as a container that includes `node_modules`).
- Without Razorpay keys, payments are **off** in production. For staging you may set `ALLOW_MOCK_PAYMENTS=true` to use the clearly-labelled test gateway. Never enable it on a live site.
- Razorpay: set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and point a webhook to `https://<your-domain>/api/razorpay/webhook` with `RAZORPAY_WEBHOOK_SECRET` (events: `payment.captured`, `order.paid`, `payment.failed`). Payments use the package's base currency; confirm your Razorpay account supports the selected currency.
- E-mail: set `RESEND_API_KEY` and `EMAIL_FROM` (verified domain). Without it, e-mails are recorded in the `email_outbox` table.
- Documents: stored in `STORAGE_DIR` by default (use a persistent volume). Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and a **private** bucket to use Supabase Storage instead.
- Health check: `GET /api/health`.

## Security design
Server-side authorisation on every function · scrypt password hashes, session tokens stored hashed · login/registration rate limits and lockout · no account enumeration · origin checks on uploads · magic-byte file validation, 5 MB limit · private files served via short-lived signed links bound to the user · payment signatures verified and webhooks idempotent · no card data stored · audit log · row-level security enabled on all tables as defence in depth · security headers on every response.

## Scripts
| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / run |
| `npm run typecheck` · `npm test` | Type check · unit and integration tests (database tests run when `DATABASE_URL` is set) |
| `npm run db:migrate` · `npm run db:seed` · `npm run db:setup` | Database tooling |

## Project layout
`db/migrations` SQL schema · `scripts` migrate/seed · `src/server` backend (`*.fn.ts` server functions, `*.server.ts` internals) · `src/routes` pages and API routes · `src/components` UI (`portal/` holds the three portals) · `src/lib` shared rules and helpers.

## Status of integrations
Verified end to end against a real PostgreSQL database using the built-in test gateway (registration, booking, documents, approval, payment, role isolation). The **live Razorpay**, **Resend** and **Supabase Storage** integrations are implemented but have not been exercised against real accounts – test them with your own keys in a staging environment before going live.
