import { useQueryClient } from "@tanstack/react-query";
import { Bell, Fingerprint, Headphones } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { useAction, useData } from "../../lib/api";
import { formatDateTime } from "../../lib/format";
import { changePasswordFn, getProfileFn, updateProfileFn } from "../../server/auth.fn";
import { createTicketFn, markNotificationsReadFn, myNotificationsFn, myTicketsFn } from "../../server/pilgrim.fn";
import { EmptyState, ErrorNote, Field, PageHeading, Section, Spinner, StatusBadge, inputClass, outlineButton, primaryButton, smallInputClass } from "../ui-kit";

export function NotificationsPanel({ eyebrow }: { eyebrow: string }) {
  const q = useData(["notifications"], () => myNotificationsFn());
  const read = useAction((id: string | undefined) => markNotificationsReadFn({ data: id ? { id } : {} }), { invalidate: [["notifications"], ["unread"]] });
  const unread = q.data?.filter((n) => !n.readAt).length ?? 0;
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={eyebrow} title="Notifications" copy="Booking updates, payments, document reviews and announcements." action={unread > 0 ? <button type="button" onClick={() => read.mutate(undefined)} className={outlineButton}>Mark all as read</button> : undefined} />
      {q.isLoading ? <Spinner /> : q.error ? <ErrorNote error={q.error} /> : q.data?.length ? (
        <div className="grid gap-3">
          {q.data.map((n) => (
            <div key={n.id} className={`rounded-2xl border p-4 ${n.readAt ? "border-border bg-card" : "border-primary/30 bg-primary/5"}`}>
              <div className="flex items-start justify-between gap-3">
                <div><p className="text-sm font-semibold text-foreground">{n.title}</p>{n.body && <p className="mt-1 text-xs leading-5 text-muted-foreground">{n.body}</p>}<p className="mt-2 text-[10px] text-muted-foreground">{formatDateTime(n.createdAt)}</p></div>
                {!n.readAt && <button type="button" onClick={() => read.mutate(n.id)} className="shrink-0 text-[11px] font-semibold text-primary">Mark read</button>}
              </div>
            </div>
          ))}
        </div>
      ) : <EmptyState icon={Bell} title="You're all caught up" copy="New notifications will appear here." />}
    </div>
  );
}

const TOPICS = ["Booking & packages", "Documents", "Payments", "Travel day", "Other"] as const;

export function SupportPanel() {
  const tickets = useData(["tickets"], () => myTicketsFn());
  const [form, setForm] = useState<{ topic: (typeof TOPICS)[number]; subject: string; message: string }>({ topic: "Booking & packages", subject: "", message: "" });
  const create = useAction((input: typeof form) => createTicketFn({ data: input }), { success: "Request sent. We'll reply here.", invalidate: [["tickets"]], onSuccess: () => setForm({ topic: "Booking & packages", subject: "", message: "" }) });
  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(form); };
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow="Your HajjEase space" title="Support" copy="Send a question to our team and follow the reply here." />
      <Section title="How can we help?" subtitle="Choose a topic and tell us a little more.">
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Topic"><select value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value as (typeof TOPICS)[number] })} className={inputClass}>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Subject"><input required minLength={3} maxLength={140} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className={inputClass} /></Field>
          <Field label="Message" className="sm:col-span-2"><textarea required minLength={5} maxLength={2000} rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="rounded-xl border border-input bg-background p-3 text-sm font-normal outline-hidden focus:ring-2 focus:ring-ring" /></Field>
          <div><button type="submit" disabled={create.isPending} className={primaryButton}>{create.isPending ? "Sending…" : "Send request"}</button></div>
        </form>
      </Section>
      <Section title="Your requests">
        {tickets.isLoading ? <Spinner /> : tickets.data?.length ? (
          <div className="grid gap-3">{tickets.data.map((t) => (
            <div key={t.id} className="rounded-xl border border-border p-4">
              <div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold text-foreground">{t.subject}</p><p className="mt-1 text-[11px] text-muted-foreground">{t.topic} · {formatDateTime(t.createdAt)}</p></div><StatusBadge>{t.status}</StatusBadge></div>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">{t.message}</p>
              {t.reply && <p className="mt-3 rounded-lg bg-primary/5 p-3 text-xs leading-5 text-foreground"><span className="font-semibold text-primary">Reply: </span>{t.reply}</p>}
            </div>))}</div>
        ) : <EmptyState icon={Headphones} title="No requests yet" />}
      </Section>
    </div>
  );
}

export function ProfilePanel({ eyebrow, emergency = true }: { eyebrow: string; emergency?: boolean }) {
  const client = useQueryClient();
  const q = useData(["profile"], () => getProfileFn());
  const [form, setForm] = useState<Record<string, string>>({});
  useEffect(() => { if (q.data) setForm({ fullName: q.data.fullName ?? "", phone: q.data.phone ?? "", address: q.data.address ?? "", country: q.data.country ?? "", preferredLanguage: q.data.preferredLanguage ?? "English", emergencyName: q.data.emergencyName ?? "", emergencyPhone: q.data.emergencyPhone ?? "", emergencyRelation: q.data.emergencyRelation ?? "" }); }, [q.data]);
  const save = useAction((f: Record<string, string>) => updateProfileFn({ data: f as never }), { success: "Profile saved.", onSuccess: () => { void client.invalidateQueries({ queryKey: ["me"] }); void client.invalidateQueries({ queryKey: ["profile"] }); } });
  const [pw, setPw] = useState({ current: "", next: "" });
  const changePw = useAction((p: typeof pw) => changePasswordFn({ data: p }), { success: "Password changed.", onSuccess: () => setPw({ current: "", next: "" }) });
  const set = (k: string) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={eyebrow} title="My Profile" copy={q.data?.email} />
      <Section title="Personal details">
        <div className="mb-4 flex items-center gap-3"><span className="grid size-12 place-items-center rounded-full bg-primary/10 text-primary"><Fingerprint className="size-6" /></span><p className="text-xs text-muted-foreground">{q.data?.emailVerified ? "Email verified" : "Email not verified yet"}</p></div>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(form); }} className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name"><input required value={form["fullName"] ?? ""} onChange={set("fullName")} className={smallInputClass} /></Field>
          <Field label="Phone"><input value={form["phone"] ?? ""} onChange={set("phone")} inputMode="tel" className={smallInputClass} /></Field>
          <Field label="Country"><input value={form["country"] ?? ""} onChange={set("country")} className={smallInputClass} /></Field>
          <Field label="Preferred language"><select value={form["preferredLanguage"] ?? "English"} onChange={set("preferredLanguage")} className={smallInputClass}>{["English", "Urdu", "Arabic", "Hindi"].map((l) => <option key={l}>{l}</option>)}</select></Field>
          <Field label="Address" className="sm:col-span-2"><input value={form["address"] ?? ""} onChange={set("address")} className={smallInputClass} /></Field>
          {emergency && <>
            <Field label="Emergency contact name"><input value={form["emergencyName"] ?? ""} onChange={set("emergencyName")} className={smallInputClass} /></Field>
            <Field label="Emergency contact phone"><input value={form["emergencyPhone"] ?? ""} onChange={set("emergencyPhone")} inputMode="tel" className={smallInputClass} /></Field>
            <Field label="Relationship"><input value={form["emergencyRelation"] ?? ""} onChange={set("emergencyRelation")} className={smallInputClass} /></Field>
          </>}
          <div className="sm:col-span-2"><button type="submit" disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Save changes"}</button></div>
        </form>
      </Section>
      <Section title="Change password">
        <form onSubmit={(e) => { e.preventDefault(); changePw.mutate(pw); }} className="grid gap-4 sm:grid-cols-2">
          <Field label="Current password"><input required type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} className={smallInputClass} /></Field>
          <Field label="New password" help="At least 8 characters, with a letter and a number."><input required type="password" minLength={8} autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} className={smallInputClass} /></Field>
          <div><button type="submit" disabled={changePw.isPending} className={outlineButton}>Update password</button></div>
        </form>
      </Section>
    </div>
  );
}

