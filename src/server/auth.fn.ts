import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { audit } from "./audit.server";
import { db, tx } from "./db.server";
import { env } from "./env.server";
import { AppError, guard } from "./errors.server";
import { issueToken, sendPasswordSetup, sendVerification } from "./account-mail.server";
import { portalHome } from "../lib/portal-home";
import { dummyPasswordCheck, hashPassword, newToken, rateLimit, sha256, verifyPassword } from "./security.server";
import { clientIp, createSession, destroySession, getSessionUser, requireUser, type Role } from "./session.server";
import { v } from "./validate.server";


const password = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password is too long.")
  .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), "Use at least one letter and one number.");
const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address."));


export const getMe = createServerFn({ method: "GET" }).handler(async () => {
  try {
    return await getSessionUser();
  } catch (error) {
    console.error("[getMe]", error);
    return null;
  }
});

export const registerFn = createServerFn({ method: "POST" })
  .inputValidator(
    v(
      z.object({
        fullName: z.string().trim().min(2, "Enter your full name.").max(120),
        email,
        phone: z.string().trim().max(30).optional(),
        password,
      }),
    ),
  )
  .handler(
    guard(async ({ data }) => {
      if (!(await rateLimit(`register:${clientIp()}`, 10, 3600))) throw new AppError("Too many sign-ups from this network. Please try later.", 429);
      const exists = await db.query("select 1 from users where lower(email) = $1", [data.email]);
      if (exists.rows[0]) throw new AppError("An account with this email already exists. Try signing in.", 409, "email_taken");
      const hash = await hashPassword(data.password);
      const userId = await tx(async (client) => {
        const { rows } = await client.query<{ id: string }>(
          "insert into users (email, password_hash, role) values ($1,$2,'pilgrim') returning id",
          [data.email, hash],
        );
        await client.query("insert into profiles (user_id, full_name, phone) values ($1,$2,$3)", [rows[0]!.id, data.fullName, data.phone || null]);
        return rows[0]!.id;
      });
      await createSession(userId);
      await audit({ id: userId, role: "pilgrim" }, "auth.register", "user", userId);
      void sendVerification(userId, data.email, data.fullName);
      return { ok: true as const, next: "/verify-email" };
    }),
  );

export const loginFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ email, password: z.string().min(1, "Enter your password.").max(128) })))
  .handler(
    guard(async ({ data }) => {
      const tooMany = new AppError("Too many attempts. Please wait a few minutes and try again.", 429, "rate_limited");
      if (!(await rateLimit(`login:ip:${clientIp()}`, 30, 900))) throw tooMany;
      if (!(await rateLimit(`login:email:${data.email}`, 8, 900))) throw tooMany;

      const { rows } = await db.query<{ id: string; password_hash: string; role: Role; status: string; locked_until: Date | null; email_verified_at: Date | null; full_name: string | null }>(
        `select u.id, u.password_hash, u.role, u.status, u.locked_until, u.email_verified_at, p.full_name
           from users u left join profiles p on p.user_id = u.id where lower(u.email) = $1`,
        [data.email],
      );
      const user = rows[0];
      const invalid = new AppError("Incorrect email or password.", 401, "invalid_credentials");
      if (!user) {
        await dummyPasswordCheck(data.password);
        throw invalid;
      }
      if (user.locked_until && user.locked_until.getTime() > Date.now()) throw tooMany;
      const ok = await verifyPassword(data.password, user.password_hash);
      if (!ok || user.status !== "active") {
        await db.query(
          `update users set failed_logins = failed_logins + 1,
                  locked_until = case when failed_logins + 1 >= 8 then now() + interval '15 minutes' else locked_until end
            where id = $1`,
          [user.id],
        );
        await audit({ id: user.id, role: user.role }, "auth.login_failed", "user", user.id);
        throw invalid;
      }
      if (env.requireEmailVerification && user.role === "pilgrim" && !user.email_verified_at) {
        throw new AppError("Please verify your email first. Check your inbox for the link.", 403, "email_unverified");
      }
      await db.query("update users set failed_logins = 0, locked_until = null, last_login_at = now() where id = $1", [user.id]);
      await createSession(user.id);
      await audit({ id: user.id, role: user.role }, "auth.login", "user", user.id);
      return { ok: true as const, role: user.role, next: portalHome(user.role) };
    }),
  );

export const logoutFn = createServerFn({ method: "POST" }).handler(
  guard(async () => {
    const user = await getSessionUser();
    await destroySession();
    if (user) await audit(user, "auth.logout", "user", user.id);
    return { ok: true as const };
  }),
);

export const forgotPasswordFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ email })))
  .handler(
    guard(async ({ data }) => {
      if (!(await rateLimit(`forgot:${clientIp()}`, 10, 3600)) || !(await rateLimit(`forgot:${data.email}`, 3, 3600))) {
        throw new AppError("Too many requests. Please try again later.", 429);
      }
      const { rows } = await db.query<{ id: string; full_name: string | null }>(
        "select u.id, p.full_name from users u left join profiles p on p.user_id = u.id where lower(u.email) = $1 and u.status = 'active'",
        [data.email],
      );
      if (rows[0]) void sendPasswordSetup(rows[0].id, data.email, rows[0].full_name ?? "");
      // Same answer whether or not the account exists (prevents account enumeration).
      return { ok: true as const };
    }),
  );

export const resetPasswordFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ token: z.string().min(10).max(200), password })))
  .handler(
    guard(async ({ data }) => {
      const hash = await hashPassword(data.password);
      const userId = await tx(async (client) => {
        const { rows } = await client.query<{ id: string; user_id: string }>(
          `select id, user_id from auth_tokens where token_hash = $1 and type = 'reset_password' and used_at is null and expires_at > now() for update`,
          [sha256(data.token)],
        );
        const token = rows[0];
        if (!token) throw new AppError("This reset link is invalid or has expired. Request a new one.", 400, "invalid_token");
        await client.query("update auth_tokens set used_at = now() where id = $1", [token.id]);
        await client.query("update users set password_hash = $2, failed_logins = 0, locked_until = null, email_verified_at = coalesce(email_verified_at, now()), updated_at = now() where id = $1", [token.user_id, hash]);
        await client.query("delete from sessions where user_id = $1", [token.user_id]); // sign out everywhere
        return token.user_id;
      });
      await audit({ id: userId, role: "pilgrim" }, "auth.password_reset", "user", userId);
      return { ok: true as const };
    }),
  );

export const verifyEmailFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ token: z.string().min(10).max(200) })))
  .handler(
    guard(async ({ data }) => {
      const { rows } = await db.query<{ id: string; user_id: string }>(
        `update auth_tokens set used_at = now() where token_hash = $1 and type = 'verify_email' and used_at is null and expires_at > now() returning id, user_id`,
        [sha256(data.token)],
      );
      if (!rows[0]) throw new AppError("This verification link is invalid or has expired.", 400, "invalid_token");
      await db.query("update users set email_verified_at = coalesce(email_verified_at, now()) where id = $1", [rows[0].user_id]);
      return { ok: true as const };
    }),
  );

export const resendVerificationFn = createServerFn({ method: "POST" }).handler(
  guard(async () => {
    const user = await requireUser();
    if (user.emailVerified) return { ok: true as const, already: true };
    if (!(await rateLimit(`resend:${user.id}`, 3, 3600))) throw new AppError("Please wait before requesting another email.", 429);
    await sendVerification(user.id, user.email, user.fullName);
    return { ok: true as const, already: false };
  }),
);

export const getProfileFn = createServerFn({ method: "GET" }).handler(
  guard(async () => {
    const user = await requireUser();
    const { rows } = await db.query(
      `select full_name as "fullName", phone, address, country, preferred_language as "preferredLanguage",
              emergency_contact_name as "emergencyName", emergency_contact_phone as "emergencyPhone",
              emergency_contact_relation as "emergencyRelation"
         from profiles where user_id = $1`,
      [user.id],
    );
    return { email: user.email, role: user.role, emailVerified: user.emailVerified, ...rows[0]! };
  }),
);

export const updateProfileFn = createServerFn({ method: "POST" })
  .inputValidator(
    v(
      z.object({
        fullName: z.string().trim().min(2).max(120),
        phone: z.string().trim().max(30).optional().default(""),
        address: z.string().trim().max(300).optional().default(""),
        country: z.string().trim().max(80).optional().default(""),
        preferredLanguage: z.enum(["English", "Urdu", "Arabic", "Hindi"]).default("English"),
        emergencyName: z.string().trim().max(120).optional().default(""),
        emergencyPhone: z.string().trim().max(30).optional().default(""),
        emergencyRelation: z.string().trim().max(60).optional().default(""),
      }),
    ),
  )
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser();
      await db.query(
        `update profiles set full_name=$2, phone=nullif($3,''), address=nullif($4,''), country=nullif($5,''), preferred_language=$6,
                emergency_contact_name=nullif($7,''), emergency_contact_phone=nullif($8,''), emergency_contact_relation=nullif($9,''), updated_at=now()
          where user_id=$1`,
        [user.id, data.fullName, data.phone, data.address, data.country, data.preferredLanguage, data.emergencyName, data.emergencyPhone, data.emergencyRelation],
      );
      return { ok: true as const };
    }),
  );

export const changePasswordFn = createServerFn({ method: "POST" })
  .inputValidator(v(z.object({ current: z.string().min(1).max(128), next: password })))
  .handler(
    guard(async ({ data }) => {
      const user = await requireUser();
      const { rows } = await db.query<{ password_hash: string }>("select password_hash from users where id = $1", [user.id]);
      if (!rows[0] || !(await verifyPassword(data.current, rows[0].password_hash))) throw new AppError("Your current password is incorrect.", 400);
      await db.query("update users set password_hash = $2, updated_at = now() where id = $1", [user.id, await hashPassword(data.next)]);
      await audit(user, "auth.password_changed", "user", user.id);
      return { ok: true as const };
    }),
  );
