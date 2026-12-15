import { deleteCookie, getCookie, getRequest, getRequestIP, setCookie } from "@tanstack/react-start/server";

import { db } from "./db.server";
import { env } from "./env.server";
import { forbidden, unauthorized } from "./errors.server";
import { newToken, sha256 } from "./security.server";

const COOKIE = "he_session";

export type Role = "pilgrim" | "admin" | "staff";
export type SessionUser = {
  id: string;
  email: string;
  role: Role;
  fullName: string;
  phone: string | null;
  emailVerified: boolean;
};

const cookieOptions = (maxAgeSeconds: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: env.isProd || env.appUrl.startsWith("https://"),
  path: "/",
  maxAge: maxAgeSeconds,
});

export const clientIp = () => {
  try {
    return getRequestIP({ xForwardedFor: true }) ?? "unknown";
  } catch {
    return "unknown";
  }
};

export async function createSession(userId: string) {
  const token = newToken();
  const maxAge = env.sessionDays * 86_400;
  let userAgent: string | null = null;
  try {
    userAgent = getRequest().headers.get("user-agent")?.slice(0, 255) ?? null;
  } catch {
    /* no request */
  }
  await db.query(
    `insert into sessions (user_id, token_hash, expires_at, ip, user_agent)
     values ($1, $2, now() + make_interval(secs => $3), $4, $5)`,
    [userId, sha256(token), maxAge, clientIp(), userAgent],
  );
  setCookie(COOKIE, token, cookieOptions(maxAge));
}

export async function destroySession() {
  const token = getCookie(COOKIE);
  if (token) await db.query("delete from sessions where token_hash = $1", [sha256(token)]);
  deleteCookie(COOKIE, { path: "/" });
}

export async function sessionUserFromToken(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  const { rows } = await db.query<SessionUser>(
    `select u.id, u.email, u.role, coalesce(p.full_name, u.email) as "fullName", p.phone,
            (u.email_verified_at is not null) as "emailVerified"
       from sessions s
       join users u on u.id = s.user_id
       left join profiles p on p.user_id = u.id
      where s.token_hash = $1 and s.expires_at > now() and u.status = 'active'`,
    [sha256(token)],
  );
  return rows[0] ?? null;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  return sessionUserFromToken(getCookie(COOKIE));
}

/** Throws 401 if signed out, 403 if the signed-in role is not allowed. */
export async function requireUser(...roles: Role[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw unauthorized();
  if (roles.length > 0 && !roles.includes(user.role)) throw forbidden();
  return user;
}

export const cookieNameForTests = COOKIE;
