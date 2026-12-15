import { db, type Db } from "./db.server";
import { emailLayout, sendEmail } from "./mailer.server";
import { env } from "./env.server";

export async function notifyUser(
  userId: string,
  title: string,
  body = "",
  opts: { type?: string; link?: string; email?: boolean; client?: Db } = {},
) {
  const client = opts.client ?? db;
  await client.query(`insert into notifications (user_id, type, title, body, link) values ($1,$2,$3,$4,$5)`, [
    userId,
    opts.type ?? "info",
    title,
    body,
    opts.link ?? null,
  ]);
  if (opts.email) {
    const { rows } = await db.query<{ email: string }>("select email from users where id = $1", [userId]);
    const to = rows[0]?.email;
    if (to) {
      void sendEmail(to, title, emailLayout(title, `<p>${body}</p>`, opts.link ? { label: "Open HajjEase", url: `${env.appUrl}${opts.link}` } : undefined));
    }
  }
}

export async function notifyAdmins(title: string, body = "", link?: string, client: Db = db) {
  await client.query(
    `insert into notifications (user_id, type, title, body, link)
     select id, 'admin', $1, $2, $3 from users where role = 'admin' and status = 'active'`,
    [title, body, link ?? null],
  );
}
