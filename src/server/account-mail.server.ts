import { db } from "./db.server";
import { env } from "./env.server";
import { emailLayout, sendEmail } from "./mailer.server";
import { newToken, sha256 } from "./security.server";

export async function issueToken(userId: string, type: "verify_email" | "reset_password", hours: number) {
  const token = newToken();
  await db.query("update auth_tokens set used_at = now() where user_id = $1 and type = $2 and used_at is null", [userId, type]);
  await db.query(
    `insert into auth_tokens (user_id, type, token_hash, expires_at) values ($1,$2,$3, now() + make_interval(hours => $4))`,
    [userId, type, sha256(token), hours],
  );
  return token;
}

export async function sendVerification(userId: string, to: string, name: string) {
  const token = await issueToken(userId, "verify_email", 48);
  const url = `${env.appUrl}/verify-email?token=${token}`;
  await sendEmail(to, "Verify your HajjEase email", emailLayout("Verify your email", `<p>Assalamu alaikum ${name},</p><p>Please confirm your email address to finish setting up your HajjEase account.</p>`, { label: "Verify email", url }));
}

export async function sendPasswordSetup(userId: string, to: string, name: string, hours = 1, invite = false) {
  const token = await issueToken(userId, "reset_password", hours);
  const url = `${env.appUrl}/reset-password?token=${token}`;
  await sendEmail(
    to,
    invite ? "Set your HajjEase password" : "Reset your HajjEase password",
    emailLayout(invite ? "Welcome to HajjEase" : "Reset your password", `<p>Assalamu alaikum ${name},</p><p>${invite ? "An account has been created for you. Choose a password to get started." : "Use the button below to choose a new password. If you did not ask for this, you can ignore this email."}</p><p style="color:#6b7280;font-size:13px">This link expires in ${hours} hour${hours === 1 ? "" : "s"}.</p>`, { label: "Choose password", url }),
  );
  return url;
}
