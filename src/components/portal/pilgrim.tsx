import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, BriefcaseBusiness, CalendarDays, Clock3, CreditCard, FileCheck2, FileText, Headphones, Plus, QrCode, Sparkles, Trash2, Users, WalletCards, BadgeCheck } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { errorMessage, useAction, useData } from "../../lib/api";
import { DOCUMENT_TYPES, MAX_UPLOAD_BYTES, REQUIRED_DOCUMENT_TYPES } from "../../lib/booking-rules";
import { formatDate, formatDateTime, formatMoney } from "../../lib/format";
import type { BookingDetail, MemberData } from "../../lib/types";
import { addMemberFn, cancelBookingFn, listMyBookingsFn, removeMemberFn, resubmitBookingFn, updateMemberFn, getBookingFn } from "../../server/booking.fn";
import { deleteDocumentFn, getDocumentLinkFn } from "../../server/documents.fn";
import { resendVerificationFn } from "../../server/auth.fn";
import { myDocumentsFn, myItineraryFn, myPaymentsFn, pilgrimIdFn, pilgrimOverviewFn } from "../../server/pilgrim.fn";
import { EmptyState, ErrorNote, Field, MetricCard, Modal, PageHeading, ProgressLine, Section, Spinner, StatusBadge, chipButton, inputClass, outlineButton, primaryButton, smallInputClass } from "../ui-kit";
import { PayButton } from "./pay";

const EYEBROW = "Your HajjEase space";
const ACTIVE_STATES = ["approved", "confirmed"];

export function PilgrimOverview() {
  const q = useData(["pilgrim-overview"], () => pilgrimOverviewFn());
  const resend = useAction(() => resendVerificationFn(), { success: "Verification email sent." });
  if (q.isLoading) return <Spinner />;
  if (q.error || !q.data) return <ErrorNote error={q.error} />;
  const { booking, docs, milestones, fullName, emailVerified } = q.data;
  const first = fullName.split(" ")[0];
  const banner = !emailVerified && (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/10 p-4 text-sm text-foreground">
      <span>Please verify your email address to secure your account.</span>
      <button type="button" onClick={() => resend.mutate(undefined)} disabled={resend.isPending} className={outlineButton}>Resend email</button>
    </div>
  );
  if (!booking) {
    return (
      <div className="grid gap-6">
        {banner}
        <PageHeading eyebrow="Your journey, in one place" title={`Assalamu alaikum, ${first}`} copy="You don't have a booking yet. Choose a package to begin planning your Hajj." />
        <EmptyState icon={BriefcaseBusiness} title="Start your first booking" copy="Browse our packages, pick a departure and add your family. Our team reviews every booking before payment opens." />
        <div><Link to="/packages" className={primaryButton}>Explore packages <ArrowRight className="size-3.5" /></Link></div>
      </div>
    );
  }
  const next = booking.installments.find((i) => i.view !== "paid");
  const payable = ACTIVE_STATES.includes(booking.status);
  const paidPct = booking.totalMinor ? Math.round((booking.paidMinor / booking.totalMinor) * 100) : 0;
  const docPct = docs.required ? Math.round((docs.ready / docs.required) * 100) : 0;
  return (
    <div className="grid gap-6">
      {banner}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Your journey, in one place</p><h1 className="mt-2 font-serif text-3xl text-foreground sm:text-4xl">Assalamu alaikum, {first}</h1><p className="mt-2 text-sm text-muted-foreground">Here's the latest on your journey.</p></div>
        <StatusBadge>{booking.status}</StatusBadge>
      </div>
      {booking.adminNote && ["needs_correction", "rejected"].includes(booking.status) && <div role="alert" className="rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-foreground"><b>Message from our team:</b> {booking.adminNote}</div>}
      <div className="overflow-hidden rounded-2xl bg-primary text-primary-foreground">
        <div className="grid lg:grid-cols-[1.2fr_.8fr]">
          <div className="p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3"><span className="rounded-full bg-primary-foreground/12 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.13em] text-accent">Your upcoming journey</span><span className="text-xs text-primary-foreground/65">Booking ref. {booking.reference}</span></div>
            <h2 className="mt-5 font-serif text-3xl">{booking.departure.season} · {booking.package.name}</h2>
            <p className="mt-2 text-sm text-primary-foreground/70">{booking.package.hotelSummary}</p>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-xs text-primary-foreground/75">
              <span className="inline-flex items-center gap-2"><CalendarDays className="size-4 text-accent" />{formatDate(booking.departure.departureDate)} – {formatDate(booking.departure.returnDate)}</span>
              <span className="inline-flex items-center gap-2"><Users className="size-4 text-accent" />{booking.group ? booking.group.name : "Group to be assigned"}</span>
            </div>
            <Link to="/pilgrim/$section" params={{ section: "itinerary" }} className="mt-7 inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-xs font-semibold text-foreground">View travel itinerary <ArrowRight className="size-3.5" /></Link>
          </div>
          <div className="relative hidden min-h-48 lg:block"><img src={booking.package.imageUrl} alt="" width="900" height="500" loading="lazy" className="absolute inset-0 size-full object-cover" /><div className="absolute inset-0 bg-linear-to-r from-primary/50 to-transparent" /></div>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Package total" value={formatMoney(booking.totalMinor, booking.currency)} change={`${booking.pilgrimCount} pilgrim${booking.pilgrimCount === 1 ? "" : "s"}`} icon={BriefcaseBusiness} />
        <MetricCard label="Amount paid" value={formatMoney(booking.paidMinor, booking.currency)} change={`${booking.payments.filter((p) => p.status === "succeeded").length} payment(s)`} icon={CreditCard} />
        <MetricCard label="Balance remaining" value={formatMoney(booking.balanceMinor, booking.currency)} change={next ? `Next due ${formatDate(next.dueDate)}` : "Fully paid"} icon={WalletCards} />
        <MetricCard label="Documents ready" value={`${docs.ready} of ${docs.required}`} change={docs.attention ? `${docs.attention} need your attention` : "Approved documents"} icon={FileCheck2} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.1fr_.9fr]">
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4"><div><h2 className="text-base font-semibold text-foreground">Your preparation</h2><p className="mt-1 text-xs text-muted-foreground">A simple view of what is in place</p></div><Link to="/pilgrim/$section" params={{ section: "documents" }} className="text-xs font-semibold text-primary">View details</Link></div>
          <div className="mt-6 grid gap-5"><ProgressLine value={docPct} label="Document verification" note={`${docs.ready} of ${docs.required} approved`} /><ProgressLine value={paidPct} label="Payment plan" note={`${formatMoney(booking.paidMinor, booking.currency)} of ${formatMoney(booking.totalMinor, booking.currency)}`} /></div>
          <div className="mt-6 rounded-xl bg-accent/15 p-4"><div className="flex gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-card text-primary"><Clock3 className="size-4" /></span><div>
            {!payable ? <><p className="text-sm font-semibold text-foreground">{booking.status === "pending_review" ? "Your booking is being reviewed" : "Payment is not open"}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Payment opens once our team approves your booking and documents.</p></>
              : next ? <><p className="text-sm font-semibold text-foreground">{next.label} due {formatDate(next.dueDate)}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{formatMoney(next.amountMinor - next.paidMinor, booking.currency)} · <Link to="/pilgrim/$section" params={{ section: "installments" }} className="font-semibold text-primary">Pay from your installments</Link></p></>
              : <><p className="text-sm font-semibold text-foreground">You're fully paid</p><p className="mt-1 text-xs text-muted-foreground">Thank you.</p></>}
          </div></div></div>
        </section>
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4"><div><h2 className="text-base font-semibold text-foreground">What's next</h2><p className="mt-1 text-xs text-muted-foreground">Upcoming payments and itinerary</p></div><CalendarDays className="size-5 text-primary" /></div>
          <div className="mt-5 grid gap-4">{milestones.length === 0 && <p className="text-xs text-muted-foreground">Nothing scheduled yet.</p>}{milestones.map((m, index) => (
            <div key={`${m.date}-${m.title}`} className="flex gap-3"><div className="flex w-12 shrink-0 flex-col items-center"><span className="text-[9px] font-bold tracking-wider text-primary">{formatDate(m.date, { month: "short" }).toUpperCase()}</span><span className="text-base font-semibold text-foreground">{m.date.slice(-2)}</span>{index < milestones.length - 1 && <span className="mt-1 h-full w-px bg-border" />}</div><div className="pb-3"><p className="text-sm font-semibold text-foreground">{m.title}</p><p className="mt-1 text-xs text-muted-foreground">{m.copy}</p></div></div>))}</div>
        </section>
      </div>
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4"><div><h2 className="text-base font-semibold text-foreground">Quick actions</h2><p className="mt-1 text-xs text-muted-foreground">Pick up where you left off</p></div><Sparkles className="size-5 text-accent" /></div>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">{([["Add a document", "documents", FileCheck2], ["View payments", "payments", CreditCard], ["Open pilgrim ID", "pilgrim-id", QrCode], ["Ask for support", "support", Headphones]] as const).map(([label, slug, Icon]) => (
          <Link key={slug} to="/pilgrim/$section" params={{ section: slug }} className="flex min-h-20 flex-col justify-between rounded-xl border border-border p-3 transition-colors hover:border-primary/30 hover:bg-primary/5"><Icon className="size-4 text-primary" /><span className="text-xs font-semibold text-foreground">{label}</span></Link>))}</div>
      </section>
    </div>
  );
}

/* ───────── Bookings ───────── */
function BookingCard({ id }: { id: string }) {
  const list = useData(["bookings"], () => listMyBookingsFn());
  const b = list.data?.find((x) => x.id === id);
  const [open, setOpen] = useState(false);
  const detail = useData(["booking", id], () => getBookingFn({ data: { id } }), { enabled: open });
  const invalidate = [["bookings"], ["booking", id], ["pilgrim-overview"], ["primary-booking"]];
  const cancel = useAction(() => cancelBookingFn({ data: { id } }), { success: "Booking cancelled.", invalidate });
  const resubmit = useAction(() => resubmitBookingFn({ data: { id } }), { success: "Resubmitted for review.", invalidate });
  if (!b) return null;
  const cancellable = ["pending_review", "needs_correction", "approved"].includes(b.status) && b.paidMinor === 0;
  return (
    <article className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-semibold text-primary">{b.reference}</p><h3 className="mt-1 text-base font-semibold text-foreground">{b.package.name} · {b.departure.season}</h3><p className="mt-1 text-xs text-muted-foreground">{formatDate(b.departure.departureDate)} – {formatDate(b.departure.returnDate)} · {b.pilgrimCount} pilgrim{b.pilgrimCount === 1 ? "" : "s"}{b.group ? ` · ${b.group.name}` : ""}</p></div>
        <StatusBadge>{b.status}</StatusBadge>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs"><span className="text-muted-foreground">Paid <b className="text-foreground">{formatMoney(b.paidMinor, b.currency)}</b> of <b className="text-foreground">{formatMoney(b.totalMinor, b.currency)}</b></span>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setOpen((v) => !v)} className={outlineButton}>{open ? "Hide details" : "View details"}</button>
          {b.status === "needs_correction" && <button type="button" onClick={() => resubmit.mutate(undefined)} className={primaryButton}>Resubmit for review</button>}
          {cancellable && <button type="button" onClick={() => { if (confirm("Cancel this booking? This cannot be undone.")) cancel.mutate(undefined); }} className={outlineButton}>Cancel booking</button>}
        </div>
      </div>
      {open && (detail.isLoading ? <Spinner /> : detail.data ? <BookingDetailView booking={detail.data} /> : <ErrorNote error={detail.error} />)}
    </article>
  );
}

function BookingDetailView({ booking }: { booking: BookingDetail }) {
  return (
    <div className="mt-4 grid gap-5 border-t border-border pt-4 text-xs">
      {booking.adminNote && <p className="rounded-lg bg-warning/10 p-3 text-foreground"><b>Note from our team:</b> {booking.adminNote}</p>}
      <div><p className="font-semibold text-foreground">Travellers</p><ul className="mt-2 grid gap-1 text-muted-foreground">{booking.members.map((m) => <li key={m.id}>{m.fullName} · {m.relation}</li>)}</ul></div>
      <div><p className="font-semibold text-foreground">Payment schedule</p><div className="mt-2 grid gap-2">{booking.installments.map((i) => <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-2.5"><span className="text-muted-foreground">{i.label} · due {formatDate(i.dueDate)}</span><span className="font-semibold text-foreground">{formatMoney(i.amountMinor, booking.currency)}</span><StatusBadge>{i.view === "paid" ? "Paid" : i.view === "overdue" ? "Overdue" : i.view === "due_soon" ? "Due soon" : "Upcoming"}</StatusBadge></div>)}</div></div>
    </div>
  );
}

export function PilgrimBookings() {
  const q = useData(["bookings"], () => listMyBookingsFn());
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title="My Bookings" copy="Track each booking from review to confirmation." action={<Link to="/packages" className={primaryButton}><Plus className="size-4" />New booking</Link>} />
      {q.isLoading ? <Spinner /> : q.error ? <ErrorNote error={q.error} /> : q.data?.length ? <div className="grid gap-4">{q.data.map((b) => <BookingCard key={b.id} id={b.id} />)}</div> : <EmptyState icon={BriefcaseBusiness} title="No bookings yet" copy="Choose a package to start your first booking." />}
    </div>
  );
}

/* ───────── Family ───────── */
type MemberForm = { fullName: string; relation: string; gender: string; dateOfBirth: string; nationality: string; passportNumber: string; phone: string };
const emptyMember = (m?: MemberData): MemberForm => ({ fullName: m?.fullName ?? "", relation: m?.relation ?? "Family member", gender: m?.gender ?? "", dateOfBirth: m?.dateOfBirth ?? "", nationality: m?.nationality ?? "", passportNumber: m?.passportNumber ?? "", phone: m?.phone ?? "" });
const toMemberInput = (f: MemberForm) => ({ fullName: f.fullName, relation: f.relation, ...(f.gender ? { gender: f.gender as "male" } : {}), ...(f.dateOfBirth ? { dateOfBirth: f.dateOfBirth } : {}), ...(f.nationality ? { nationality: f.nationality } : {}), ...(f.passportNumber ? { passportNumber: f.passportNumber } : {}), ...(f.phone ? { phone: f.phone } : {}) });

export function PilgrimFamily() {
  const q = useData(["primary-booking"], () => myDocumentsFn());
  const [editing, setEditing] = useState<{ member?: MemberData } | null>(null);
  const [form, setForm] = useState<MemberForm>(emptyMember());
  const booking = q.data?.booking;
  const invalidate = [["primary-booking"], ["bookings"], ["pilgrim-overview"], ["payments"]];
  const save = useAction((f: MemberForm) => editing?.member ? updateMemberFn({ data: { bookingId: booking!.id, memberId: editing.member.id, member: toMemberInput(f) } }) : addMemberFn({ data: { bookingId: booking!.id, member: toMemberInput(f) } }), { success: "Saved.", invalidate, onSuccess: () => setEditing(null) });
  const remove = useAction((memberId: string) => removeMemberFn({ data: { bookingId: booking!.id, memberId } }), { success: "Traveller removed.", invalidate });
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  if (!booking) return <div className="grid gap-6"><PageHeading eyebrow={EYEBROW} title="My Family" /><EmptyState icon={Users} title="No booking yet" copy="Travellers appear here once you create a booking." /></div>;
  const open = ["pending_review", "needs_correction"].includes(booking.status);
  const openEditor = (member?: MemberData) => { setForm(emptyMember(member)); setEditing(member ? { member } : {}); };
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(form); };
  const set = (k: keyof MemberForm) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title="My Family" copy={`Travellers on booking ${booking.reference}.`} action={open ? <button type="button" onClick={() => openEditor()} className={primaryButton}><Plus className="size-4" />Add traveller</button> : undefined} />
      {!open && <p className="rounded-xl bg-muted p-3 text-xs leading-5 text-muted-foreground">This booking has been reviewed, so travellers can only be edited, not added or removed. Open a support request to change the party size.</p>}
      <div className="grid gap-3 sm:grid-cols-2">{booking.members.map((m) => (
        <div key={m.id} className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">{m.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("")}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-foreground">{m.fullName}</p><p className="mt-1 text-xs text-muted-foreground">{m.relation}{m.passportNumber ? ` · Passport ${m.passportNumber}` : ""}</p></div></div>
          <div className="mt-3 flex gap-2"><button type="button" onClick={() => openEditor(m)} className={outlineButton}>Edit</button>{open && !m.isLead && <button type="button" onClick={() => { if (confirm(`Remove ${m.fullName}? The total and payment plan will be recalculated.`)) remove.mutate(m.id); }} className={outlineButton}><Trash2 className="size-3.5" />Remove</button>}</div>
        </div>))}</div>
      {editing && (
        <Modal title={editing.member ? "Edit traveller" : "Add traveller"} onClose={() => setEditing(null)} wide>
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" className="sm:col-span-2"><input required value={form.fullName} onChange={set("fullName")} className={smallInputClass} /></Field>
            {!editing.member?.isLead && <Field label="Relationship"><input value={form.relation} onChange={set("relation")} className={smallInputClass} /></Field>}
            <Field label="Gender"><select value={form.gender} onChange={set("gender")} className={smallInputClass}><option value="">Select</option><option value="male">Male</option><option value="female">Female</option></select></Field>
            <Field label="Date of birth"><input type="date" value={form.dateOfBirth} onChange={set("dateOfBirth")} className={smallInputClass} /></Field>
            <Field label="Nationality"><input value={form.nationality} onChange={set("nationality")} className={smallInputClass} /></Field>
            <Field label="Passport number"><input value={form.passportNumber} onChange={set("passportNumber")} className={smallInputClass} /></Field>
            <Field label="Phone"><input value={form.phone} onChange={set("phone")} className={smallInputClass} /></Field>
            {!editing.member && <p className="text-[11px] text-muted-foreground sm:col-span-2">Adding a traveller updates your booking total and payment plan.</p>}
            <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setEditing(null)} className={outlineButton}>Cancel</button><button type="submit" disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Save"}</button></div>
          </form>
        </Modal>
      )}
    </div>
  );
}

/* ───────── Documents ───────── */
const docLabel = (type: string) => DOCUMENT_TYPES.find(([k]) => k === type)?.[1] ?? type;

export function PilgrimDocuments() {
  const client = useQueryClient();
  const q = useData(["primary-booking"], () => myDocumentsFn());
  const [memberId, setMemberId] = useState("");
  const [type, setType] = useState("passport");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const remove = useAction((id: string) => deleteDocumentFn({ data: { id } }), { success: "Document removed.", invalidate: [["primary-booking"], ["pilgrim-overview"]] });
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  const booking = q.data?.booking;
  if (!booking) return <div className="grid gap-6"><PageHeading eyebrow={EYEBROW} title="Documents" /><EmptyState icon={FileText} title="No booking yet" copy="Create a booking first, then upload your documents here." /></div>;
  const progress = q.data?.progress;

  const upload = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) { toast.error("Choose a file first."); return; }
    if (file.size > MAX_UPLOAD_BYTES) { toast.error("File is too large (max 5 MB)."); return; }
    setBusy(true);
    try {
      const body = new FormData();
      body.set("file", file); body.set("bookingId", booking.id); body.set("type", type); body.set("memberId", memberId || booking.members[0]?.id || "");
      const response = await fetch("/api/documents/upload", { method: "POST", body });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Upload failed.");
      toast.success("Document uploaded. We'll review it shortly.");
      if (fileRef.current) fileRef.current.value = "";
      await Promise.all([client.invalidateQueries({ queryKey: ["primary-booking"] }), client.invalidateQueries({ queryKey: ["pilgrim-overview"] })]);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  const view = async (id: string) => {
    try { const { url } = await getDocumentLinkFn({ data: { id } }); window.open(url, "_blank", "noopener"); } catch (error) { toast.error(errorMessage(error)); }
  };
  const latest = (mid: string, t: string) => booking.documents.find((d) => d.memberId === mid && d.type === t);
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title="Documents" copy="Upload clear copies. Files are stored privately and only you and authorised staff can open them." />
      {progress && <p className="text-xs text-muted-foreground"><b className="text-foreground">{progress.ready} of {progress.required}</b> required documents approved.</p>}
      <Section title="Add a document" subtitle="PDF, JPG, PNG or WebP · up to 5 MB">
        <form onSubmit={upload} className="grid gap-4 sm:grid-cols-4">
          <Field label="Traveller"><select value={memberId} onChange={(e) => setMemberId(e.target.value)} className={smallInputClass}>{booking.members.map((m) => <option key={m.id} value={m.id}>{m.fullName}</option>)}</select></Field>
          <Field label="Document type"><select value={type} onChange={(e) => setType(e.target.value)} className={smallInputClass}>{DOCUMENT_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="File" className="sm:col-span-2"><input ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required className="h-10 w-full rounded-lg border border-input bg-background text-xs file:mr-3 file:h-10 file:border-0 file:bg-muted file:px-3 file:text-xs file:font-semibold" /></Field>
          <div className="sm:col-span-4"><button type="submit" disabled={busy} className={primaryButton}>{busy ? "Uploading…" : "Upload document"}</button></div>
        </form>
      </Section>
      <Section title="Checklist" subtitle="Required for every traveller">
        <div className="grid gap-4">{booking.members.map((m) => (
          <div key={m.id}><p className="text-xs font-semibold text-foreground">{m.fullName}</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">{REQUIRED_DOCUMENT_TYPES.map((t) => { const d = latest(m.id, t); return (
              <div key={t} className="flex items-center gap-3 rounded-xl border border-border p-3"><BadgeCheck className="size-4 shrink-0 text-primary" /><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-foreground">{docLabel(t)}</p><p className="mt-1">{d ? <StatusBadge>{d.status}</StatusBadge> : <span className="text-[11px] text-muted-foreground">Not uploaded</span>}</p></div></div>); })}</div></div>))}</div>
      </Section>
      <Section title="Uploaded files">
        {booking.documents.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No files uploaded yet.</p> : (
          <div className="grid gap-3">{booking.documents.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
              <div className="min-w-0"><p className="truncate text-xs font-semibold text-foreground">{docLabel(d.type)} · {d.memberName ?? "—"}</p><p className="mt-1 truncate text-[11px] text-muted-foreground">{d.originalName} · {formatDateTime(d.createdAt)}</p>{d.reviewNote && d.status === "needs_correction" && <p className="mt-1 text-[11px] text-destructive">{d.reviewNote}</p>}</div>
              <div className="flex items-center gap-2"><StatusBadge>{d.status}</StatusBadge><button type="button" onClick={() => void view(d.id)} className={`${chipButton} border border-border text-foreground`}>View</button>{d.status !== "approved" && <button type="button" onClick={() => { if (confirm("Remove this file?")) remove.mutate(d.id); }} aria-label="Remove file" className={`${chipButton} border border-border text-muted-foreground`}><Trash2 className="size-3" /></button>}</div>
            </div>))}</div>)}
      </Section>
    </div>
  );
}

/* ───────── Payments & installments ───────── */
export function PilgrimPayments({ mode }: { mode: "payments" | "installments" }) {
  const q = useData(["payments"], () => myPaymentsFn());
  const [receipt, setReceipt] = useState<{ no: string; amount: string; date: string; ref: string; method: string } | null>(null);
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  const bookings = q.data ?? [];
  if (bookings.length === 0) return <div className="grid gap-6"><PageHeading eyebrow={EYEBROW} title={mode === "payments" ? "Payments" : "Installments"} /><EmptyState icon={CreditCard} title="No payments yet" copy="Your payment plan appears here once you create a booking." /></div>;
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title={mode === "payments" ? "Payments" : "Installments"} copy={mode === "payments" ? "Your payment history and receipts." : "Your payment schedule. Payments are processed securely by our payment gateway."} />
      {bookings.map((b: { id: string; reference: string; status: string; totalMinor: number; currency: string; installments: { id: string; seq: number; label: string; dueDate: string; amountMinor: number; paidMinor: number; status: string }[]; payments: { id: string; amountMinor: number; currency: string; method: string | null; gateway: string; status: string; receiptNo: string | null; paidAt: string | null; createdAt: string }[] }) => {
        const paid = b.installments.reduce((s, i) => s + i.paidMinor, 0);
        const payable = ACTIVE_STATES.includes(b.status);
        return (
          <div key={b.id} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-3"><MetricCard label={`${b.reference} · package cost`} value={formatMoney(b.totalMinor, b.currency)} icon={BriefcaseBusiness} /><MetricCard label="Paid to date" value={formatMoney(paid, b.currency)} icon={CreditCard} /><MetricCard label="Outstanding" value={formatMoney(Math.max(b.totalMinor - paid, 0), b.currency)} icon={WalletCards} /></div>
            {!payable && <p className="rounded-xl bg-muted p-3 text-xs leading-5 text-muted-foreground">Payment opens once our team has approved booking {b.reference}. You'll be notified.</p>}
            {mode === "installments" && (
              <Section title="Payment schedule">
                <div className="grid gap-3">{b.installments.map((i) => { const remaining = i.amountMinor - i.paidMinor; const overdue = i.status !== "paid" && i.dueDate < new Date().toISOString().slice(0, 10); return (
                  <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
                    <span><span className="block text-xs font-semibold text-foreground">{i.label}</span><span className="mt-1 block text-[11px] text-muted-foreground">Due {formatDate(i.dueDate)}</span></span>
                    <span className="font-semibold text-foreground">{formatMoney(i.amountMinor, b.currency)}</span>
                    <StatusBadge>{i.status === "paid" ? "Paid" : overdue ? "Overdue" : "Upcoming"}</StatusBadge>
                    {i.status !== "paid" && payable && <PayButton installmentId={i.id} label={`Pay ${formatMoney(remaining, b.currency)}`} />}
                  </div>); })}</div>
              </Section>)}
            {mode === "payments" && (
              <Section title="Payment history">
                {b.payments.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No payments yet.</p> : (
                  <div className="grid gap-3">{b.payments.map((p) => (
                    <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
                      <span><span className="block text-xs font-semibold text-foreground">{formatMoney(p.amountMinor, p.currency)}</span><span className="mt-1 block text-[11px] text-muted-foreground">{formatDateTime(p.paidAt ?? p.createdAt)}{p.method ? ` · ${p.method}` : ""}{p.gateway === "mock" ? " · test" : ""}</span></span>
                      <StatusBadge>{p.status}</StatusBadge>
                      {p.status === "succeeded" && p.receiptNo && <button type="button" onClick={() => setReceipt({ no: p.receiptNo!, amount: formatMoney(p.amountMinor, p.currency), date: formatDateTime(p.paidAt), ref: b.reference, method: p.method ?? "Online" })} className={`${chipButton} bg-primary/8 text-primary`}>View receipt</button>}
                    </div>))}</div>)}
              </Section>)}
          </div>);
      })}
      {receipt && (
        <Modal title="Payment receipt" onClose={() => setReceipt(null)}>
          <div id="receipt" className="grid gap-3 text-sm">
            {([["Receipt no.", receipt.no], ["Booking", receipt.ref], ["Amount", receipt.amount], ["Paid on", receipt.date], ["Method", receipt.method]] as const).map(([l, v]) => <div key={l} className="flex justify-between gap-3 border-b border-border pb-2"><span className="text-muted-foreground">{l}</span><span className="font-medium text-foreground">{v}</span></div>)}
          </div>
          <div className="mt-5 flex justify-end"><button type="button" onClick={() => window.print()} className={primaryButton}>Print / save as PDF</button></div>
        </Modal>)}
    </div>
  );
}

/* ───────── Itinerary ───────── */
export function PilgrimItinerary() {
  const q = useData(["itinerary"], () => myItineraryFn());
  if (q.isLoading) return <Spinner />;
  if (q.error || !q.data) return <ErrorNote error={q.error} />;
  const days = new Map<string, typeof q.data.items>();
  for (const item of q.data.items) days.set(item.dayDate, [...(days.get(item.dayDate) ?? []), item]);
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title="Travel Itinerary" copy={q.data.season ? `${q.data.season}${q.data.group ? ` · ${q.data.group}` : ""}` : "Your day-by-day plan."} />
      {days.size === 0 ? <EmptyState icon={CalendarDays} title="Your itinerary isn't published yet" copy="Once your group is assigned and the schedule is ready, it will appear here." /> : (
        <section className="rounded-2xl border border-border bg-card p-5"><div className="grid gap-5">{[...days.entries()].map(([date, items]) => (
          <div key={date} className="flex gap-3"><span className="w-16 shrink-0 text-[11px] font-bold tracking-wide text-primary">{formatDate(date, { day: "numeric", month: "short" }).toUpperCase()}</span>
            <div className="flex-1 border-b border-border pb-4"><div className="grid gap-3">{items.map((i) => <div key={i.id}><p className="text-sm font-semibold text-foreground">{i.startTime ? `${i.startTime} · ` : ""}{i.title}</p>{(i.location || i.notes) && <p className="mt-1 text-xs leading-5 text-muted-foreground">{[i.location, i.notes].filter(Boolean).join(" · ")}</p>}</div>)}</div></div></div>))}</div></section>)}
    </div>
  );
}

/* ───────── Digital ID ───────── */
export function PilgrimId() {
  const q = useData(["pilgrim-id"], () => pilgrimIdFn());
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  const d = q.data;
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title="Digital Pilgrim ID" copy="Show this to your group leader. It is issued once your booking is approved." />
      {!d || d.cards.length === 0 ? <EmptyState icon={QrCode} title="Your ID is not ready yet" copy="Digital IDs are issued once your booking has been approved." /> : (
        <div className="grid gap-5">{d.cards.map((c) => (
          <div key={c.memberId} className="mx-auto w-full max-w-2xl rounded-[1.6rem] border border-border bg-card p-5 shadow-lg sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-5">
              <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Digital pilgrim ID</p><h2 className="mt-2 font-serif text-3xl text-foreground">{c.name}</h2><p className="mt-2 text-sm text-muted-foreground">Booking {d.reference}{d.group ? ` · ${d.group}` : ""}</p></div>
              <div role="img" aria-label="QR code for this pilgrim" className="size-36 shrink-0" dangerouslySetInnerHTML={{ __html: c.qrSvg }} />
            </div>
            <div className="mt-7 grid grid-cols-2 gap-3 border-t border-border pt-5 text-sm"><div><p className="text-xs text-muted-foreground">Travel leader</p><p className="mt-1 font-semibold text-foreground">{d.leader ?? "To be assigned"}</p></div><div><p className="text-xs text-muted-foreground">Emergency contact</p><p className="mt-1 font-semibold text-foreground">{d.emergency ?? "Add one in your profile"}</p></div></div>
          </div>))}</div>)}
    </div>
  );
}
