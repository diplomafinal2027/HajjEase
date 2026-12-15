import { db } from "./db.server";
import { env } from "./env.server";

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function emailLayout(title: string, bodyHtml: string, button?: { label: string; url: string }) {
  return `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:560px;margin:auto;padding:24px;color:#1f2937">
<h2 style="color:#0f3d2e;margin:0 0 16px">HajjEase</h2><h3 style="margin:0 0 12px">${escapeHtml(title)}</h3>
<div style="line-height:1.6;font-size:15px">${bodyHtml}</div>
${button ? `<p style="margin:24px 0"><a href="${button.url}" style="background:#0f3d2e;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">${escapeHtml(button.label)}</a></p>` : ""}
<p style="color:#6b7280;font-size:12px;margin-top:28px">You received this because of activity on your HajjEase account.</p></div>`;
}

/**
 * Sends through Resend when RESEND_API_KEY is set; otherwise the message is recorded in
 * email_outbox (status "logged") and printed to the server log so it can be inspected in dev.
 * Never throws — an email failure must not break a booking or payment.
 */
export async function sendEmail(to: string, subject: string, html: string) {
  try {
    if (!env.resendApiKey) {
      await db.query(`insert into email_outbox (to_email, subject, body, status) values ($1,$2,$3,'logged')`, [to, subject, html]);
      if (!env.isProd) console.info(`[email:logged] to=${to} subject="${subject}"`);
      return;
    }
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.emailFrom, to: [to], subject, html }),
    });
    const payload = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
    await db.query(
      `insert into email_outbox (to_email, subject, body, status, provider_id, error) values ($1,$2,$3,$4,$5,$6)`,
      [to, subject, html, response.ok ? "sent" : "failed", payload.id ?? null, response.ok ? null : (payload.message ?? `HTTP ${response.status}`)],
    );
  } catch (error) {
    console.error("[email] failed", error);
  }
}
