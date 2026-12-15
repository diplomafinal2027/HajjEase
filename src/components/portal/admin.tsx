import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Activity, BriefcaseBusiness, ChevronRight, CreditCard, FileCheck2, FileText, Plane, Plus, Search, Users, WalletCards } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ENTITIES, type EntityKey, type Field as EntityField } from "../../lib/admin-entities";
import { errorMessage, useAction, useData } from "../../lib/api";
import { DOCUMENT_TYPES } from "../../lib/booking-rules";
import { formatDate, formatDateTime, formatMoney } from "../../lib/format";
import { CurrencyPrices } from "../currency-prices";
import {
  adminAnnouncementsFn, adminAssignGroupFn, adminAuditFn, adminBookingDetailFn, adminBookingsFn, adminDashboardFn, adminDeleteFn, adminDocumentsFn, adminEmailOutboxFn, adminInstallmentsFn,
  adminListFn, adminLookupsFn, adminPaymentsFn, adminPilgrimsFn, adminRefundsFn, adminReportFn, adminSaveFn, adminSetBookingStatusFn, adminStaffFn, adminTicketsFn, assignStaffFn, createRefundFn,
  createStaffFn, getSettingsFn, processRefundFn, recordManualPaymentFn, replyTicketFn, reviewDocumentFn, saveSettingsFn, sendAnnouncementFn, setUserStatusFn,
} from "../../server/admin.fn";
import { getDocumentLinkFn } from "../../server/documents.fn";
import { DataTable, EmptyState, ErrorNote, Field, MetricCard, Modal, PageHeading, Section, Spinner, StatusBadge, Td, Tr, chipButton, inputClass, outlineButton, primaryButton, smallInputClass } from "../ui-kit";

const EYEBROW = "Agency operations";
const docLabel = (type: string) => DOCUMENT_TYPES.find(([k]) => k === type)?.[1] ?? type;
const money = (minor: number, currency = "INR") => formatMoney(minor, currency);

/* ───────── Dashboard ───────── */
export function AdminDashboard() {
  const q = useData(["admin-dashboard"], () => adminDashboardFn());
  if (q.isLoading) return <Spinner />;
  if (q.error || !q.data) return <ErrorNote error={q.error} />;
  const { metrics, attention, monthly, byTier, recent, adminName, currency } = q.data;
  const max = Math.max(...monthly.map((m) => m.total), 1);
  const maxTier = Math.max(...byTier.map((t) => t.n), 1);
  const items: [string, string, number, string][] = [
    ["Bookings awaiting review", "bookings", attention.bookingsPending, "pending"], ["Documents to verify", "documents", attention.docs, "pending"],
    ["Refund requests", "refunds", attention.refunds, "requests"], ["Open support tickets", "support", attention.tickets, "open"], ["Bookings without a group", "bookings", attention.unassigned, "to assign"],
  ];
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title={`Good day, ${adminName.split(" ")[0]}`} copy="Live snapshot of your Hajj season." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard label="Total bookings" value={metrics.bookings.toLocaleString()} change="Excluding cancelled / rejected" icon={BriefcaseBusiness} />
        <MetricCard label="Total pilgrims" value={metrics.pilgrims.toLocaleString()} change="On active bookings" icon={Users} />
        <MetricCard label="Revenue collected" value={money(metrics.revenue, currency)} change="Verified payments" icon={CreditCard} />
        <MetricCard label="Outstanding payments" value={money(metrics.pending, currency)} change="Approved bookings, unpaid installments" icon={WalletCards} />
        <MetricCard label="Documents to review" value={String(metrics.docs)} change="Awaiting verification" icon={FileCheck2} />
        <MetricCard label="Available seats" value={metrics.seats.toLocaleString()} change="Across open departures" icon={Plane} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.35fr_.65fr]">
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <h2 className="text-base font-semibold text-foreground">Revenue overview</h2><p className="mt-1 text-xs text-muted-foreground">Verified collections, last 12 months</p>
          <div role="img" aria-label="Monthly revenue bars" className="mt-7 flex h-44 items-end gap-2 border-b border-border pb-2 sm:gap-3">{monthly.map((m, i) => (
            <div key={m.m} className="flex h-full flex-1 flex-col items-center justify-end gap-2" title={`${m.m}: ${money(m.total, currency)}`}><div className={`w-full max-w-9 rounded-t-md ${i === monthly.length - 1 ? "bg-accent" : "bg-primary/75"}`} style={{ height: `${Math.max((m.total / max) * 100, m.total ? 4 : 1)}%` }} /><span className="text-[9px] text-muted-foreground">{m.m.slice(5)}</span></div>))}</div>
        </section>
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-6"><h2 className="text-base font-semibold text-foreground">Package popularity</h2><p className="mt-1 text-xs text-muted-foreground">Bookings by tier</p>
          <div className="mt-6 grid gap-5">{byTier.map((t) => <div key={t.tier}><div className="flex justify-between text-xs"><span className="font-medium text-foreground">{t.tier}</span><span className="text-muted-foreground">{t.n} bookings</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(t.n / maxTier) * 100}%` }} /></div></div>)}</div></section>
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><div><h2 className="text-base font-semibold text-foreground">Recent bookings</h2></div><Link to="/admin/$section" params={{ section: "bookings" }} className="text-xs font-semibold text-primary">View all</Link></div>
          <div className="mt-4"><DataTable head={["Reference", "Pilgrim", "Package", "Status"]} empty={recent.length === 0}>{recent.map((r) => <Tr key={r.id}><Td strong>{r.reference}</Td><Td>{r.pilgrim}</Td><Td className="text-muted-foreground">{r.package}</Td><Td><StatusBadge>{r.status}</StatusBadge></Td></Tr>)}</DataTable></div></section>
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-6"><h2 className="text-base font-semibold text-foreground">Needs attention</h2>
          <div className="mt-4 grid gap-3">{items.map(([title, slug, n, unit]) => <Link key={title} to="/admin/$section" params={{ section: slug }} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 hover:bg-muted"><span><span className="block text-xs font-semibold text-foreground">{title}</span><span className="mt-1 block text-[11px] text-muted-foreground">{n} {unit}</span></span><ChevronRight className="size-4 shrink-0 text-muted-foreground" /></Link>)}</div></section>
      </div>
    </div>
  );
}

/* ───────── Generic entity manager ───────── */
type Lookups = Awaited<ReturnType<typeof adminLookupsFn>>;
const cell = (value: unknown, kind?: string, currency?: string): React.ReactNode => {
  if (value === null || value === undefined || value === "") return "—";
  if (kind === "money") {
    const amountMinor = Math.round(Number(value) * 100);
    return currency
      ? <CurrencyPrices amountMinor={amountMinor} currency={currency} className="grid gap-1 text-[11px]" />
      : money(amountMinor);
  }
  if (kind === "date") return formatDate(String(value));
  if (kind === "datetime") return formatDateTime(`${String(value)}:00Z`);
  if (kind === "bool") return <StatusBadge>{value ? "Active" : "Disabled"}</StatusBadge>;
  if (kind === "badge") return <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold capitalize text-foreground">{String(value)}</span>;
  return String(value);
};

function FieldInput({ field, value, onChange, lookups }: { field: EntityField; value: unknown; onChange: (v: unknown) => void; lookups: Lookups | undefined }) {
  const common = { id: field.name, className: smallInputClass };
  switch (field.type) {
    case "textarea": return <textarea {...common} rows={3} className="rounded-lg border border-input bg-background p-3 text-sm font-normal outline-hidden focus:ring-2 focus:ring-ring" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
    case "number": case "money": return <input {...common} type="number" min={0} step={field.type === "money" ? "0.01" : "1"} required={field.required} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
    case "date": return <input {...common} type="date" required={field.required} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
    case "time": return <input {...common} type="time" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
    case "datetime": return <input {...common} type="datetime-local" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
    case "select": return <select {...common} required={field.required} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>{!field.required && <option value="">—</option>}{field.options?.map((o) => <option key={o}>{o}</option>)}</select>;
    case "lookup": return <select {...common} required={field.required} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}><option value="">{field.required ? "Select…" : "— none —"}</option>{(lookups?.[field.lookup!] ?? []).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>;
    case "checkbox": return <label className="flex h-10 items-center gap-2 text-sm font-normal"><input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} className="size-4" />Yes</label>;
    case "lines": return <textarea {...common} rows={4} className="rounded-lg border border-input bg-background p-3 text-sm font-normal outline-hidden focus:ring-2 focus:ring-ring" value={Array.isArray(value) ? value.join("\n") : String(value ?? "")} onChange={(e) => onChange(e.target.value.split("\n"))} />;
    default: return <input {...common} type="text" required={field.required} placeholder={field.placeholder} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
  }
}

export function EntityManager({ entity }: { entity: EntityKey }) {
  const meta = ENTITIES[entity];
  const list = useData(["admin-list", entity], () => adminListFn({ data: { entity } }));
  const lookups = useData(["admin-lookups"], () => adminLookupsFn());
  const [editing, setEditing] = useState<{ id?: string } | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [query, setQuery] = useState("");
  const invalidate = [["admin-list", entity], ["admin-lookups"], ["admin-dashboard"]];
  const save = useAction((v: Record<string, unknown>) => adminSaveFn({ data: { entity, ...(editing?.id ? { id: editing.id } : {}), values: v } }), { success: "Saved.", invalidate, onSuccess: () => setEditing(null) });
  const del = useAction((id: string) => adminDeleteFn({ data: { entity, id } }), { success: "Deleted.", invalidate });

  const openForm = (row?: Record<string, unknown>) => {
    const initial: Record<string, unknown> = {};
    for (const f of meta.fields) initial[f.name] = row ? (row[f.name] ?? (f.type === "checkbox" ? false : "")) : (f.default ?? (f.type === "checkbox" ? false : f.type === "lines" ? [] : ""));
    setValues(initial); setEditing(row ? { id: String(row["id"]) } : {});
  };
  const rows = (list.data ?? []).filter((r) => JSON.stringify(r).toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title={meta.title} copy={meta.blurb} action={<button type="button" onClick={() => openForm()} className={primaryButton}><Plus className="size-4" />Add {meta.singular}</button>} />
      <Section title={`${meta.title} list`} action={<label className="relative block w-full sm:max-w-xs"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" className="h-10 w-full rounded-full border border-input bg-background pl-9 pr-4 text-xs outline-hidden focus:ring-2 focus:ring-ring" /></label>}>
        {list.isLoading ? <Spinner /> : list.error ? <ErrorNote error={list.error} /> : (
          <DataTable head={[...meta.columns.map((c) => c.label), "Actions"]} empty={rows.length === 0}>{rows.map((r) => (
            <Tr key={String(r["id"])}>{meta.columns.map((c, i) => <Td key={c.key} strong={i === 0}>{cell(r[c.key], c.kind, c.currencyKey ? String(r[c.currencyKey]) : undefined)}</Td>)}
              <Td className="text-right"><div className="flex justify-end gap-1.5"><button type="button" onClick={() => openForm(r)} className={`${chipButton} border border-border text-foreground`}>Edit</button>{meta.canDelete && <button type="button" onClick={() => { if (confirm("Delete this record?")) del.mutate(String(r["id"])); }} className={`${chipButton} bg-destructive/10 text-destructive`}>Delete</button>}</div></Td></Tr>))}</DataTable>)}
      </Section>
      {editing && (
        <Modal title={`${editing.id ? "Edit" : "Add"} ${meta.singular}`} onClose={() => setEditing(null)} wide>
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(values); }} className="grid gap-4 sm:grid-cols-2">
            {meta.fields.map((f) => <Field key={f.name} label={f.label} help={f.help} className={["textarea", "lines"].includes(f.type) || f.name === "name" && entity === "packages" ? "sm:col-span-2" : ""}><FieldInput field={f} value={values[f.name]} onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))} lookups={lookups.data} /></Field>)}
            <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setEditing(null)} className={outlineButton}>Cancel</button><button type="submit" disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Save"}</button></div>
          </form>
        </Modal>)}
    </div>
  );
}

/* ───────── Bookings ───────── */
const STATUSES = ["pending_review", "needs_correction", "approved", "confirmed", "rejected", "cancelled"];

function BookingManager({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useData(["admin-booking", id], () => adminBookingDetailFn({ data: { id } }));
  const lookups = useData(["admin-lookups"], () => adminLookupsFn());
  const [note, setNote] = useState("");
  const [pay, setPay] = useState<{ id: string; amount: string; method: string } | null>(null);
  const invalidate = [["admin-booking", id], ["admin-bookings"], ["admin-dashboard"], ["admin-installments"], ["admin-payments"]];
  const setStatus = useAction((status: "approved" | "needs_correction" | "rejected" | "cancelled") => adminSetBookingStatusFn({ data: { id, status, ...(note ? { note } : {}) } }), { success: "Booking updated.", invalidate, onSuccess: () => setNote("") });
  const assign = useAction((groupId: string | null) => adminAssignGroupFn({ data: { bookingId: id, groupId } }), { success: "Group updated.", invalidate });
  const record = useAction((p: NonNullable<typeof pay>) => recordManualPaymentFn({ data: { installmentId: p.id, method: p.method as "cash", ...(p.amount ? { amount: Number(p.amount) } : {}) } }), { success: "Payment recorded.", invalidate, onSuccess: () => setPay(null) });
  const b = q.data?.booking;
  return (
    <Modal title={b ? `Booking ${b.reference}` : "Booking"} onClose={onClose} wide>
      {q.isLoading ? <Spinner /> : q.error || !b ? <ErrorNote error={q.error} /> : (
        <div className="grid gap-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold text-foreground">{b.package.name} · {b.departure.season}</p><p className="mt-1 text-muted-foreground">{formatDate(b.departure.departureDate)} – {formatDate(b.departure.returnDate)} · {b.roomSharing} sharing</p><p className="mt-1 text-muted-foreground">{q.data?.owner.email}{q.data?.owner.phone ? ` · ${q.data.owner.phone}` : ""}</p></div><StatusBadge>{b.status}</StatusBadge></div>
          <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-muted p-3"><p className="text-muted-foreground">Total</p><p className="mt-1 text-sm font-semibold text-foreground">{money(b.totalMinor, b.currency)}</p></div><div className="rounded-xl bg-muted p-3"><p className="text-muted-foreground">Paid</p><p className="mt-1 text-sm font-semibold text-foreground">{money(b.paidMinor, b.currency)}</p></div><div className="rounded-xl bg-muted p-3"><p className="text-muted-foreground">Documents approved</p><p className="mt-1 text-sm font-semibold text-foreground">{q.data?.docs.ready} / {q.data?.docs.required}</p></div></div>
          <div><p className="font-semibold text-foreground">Travellers</p><div className="mt-2 grid gap-1.5">{b.members.map((m) => <p key={m.id} className="text-muted-foreground"><span className="font-medium text-foreground">{m.fullName}</span> · {m.relation}{m.passportNumber ? ` · ${m.passportNumber}` : ""}{m.dateOfBirth ? ` · DOB ${formatDate(m.dateOfBirth)}` : ""}</p>)}</div></div>
          <div><p className="font-semibold text-foreground">Payment schedule</p><div className="mt-2 grid gap-2">{b.installments.map((i) => <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-2.5"><span className="text-muted-foreground">{i.label} · due {formatDate(i.dueDate)}</span><span className="font-semibold text-foreground">{money(i.paidMinor, b.currency)} / {money(i.amountMinor, b.currency)}</span>{i.status !== "paid" && ["approved", "confirmed"].includes(b.status) && <button type="button" onClick={() => setPay({ id: i.id, amount: "", method: "bank_transfer" })} className={`${chipButton} border border-border text-foreground`}>Record payment</button>}</div>)}</div></div>
          {pay && <form onSubmit={(e) => { e.preventDefault(); record.mutate(pay); }} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"><Field label="Amount (blank = full balance)"><input type="number" step="0.01" min="0" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} className={smallInputClass} /></Field><Field label="Method"><select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} className={smallInputClass}><option value="bank_transfer">Bank transfer</option><option value="upi">UPI</option><option value="cash">Cash</option><option value="cheque">Cheque</option></select></Field><button type="submit" disabled={record.isPending} className={primaryButton}>Save</button><button type="button" onClick={() => setPay(null)} className={outlineButton}>Cancel</button></form>}
          <Field label="Travel group"><select value={b.group?.id ?? ""} onChange={(e) => assign.mutate(e.target.value || null)} className={smallInputClass}><option value="">— not assigned —</option>{lookups.data?.groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select></Field>
          <div className="rounded-xl border border-border p-3"><Field label="Note to pilgrim (required for corrections / rejection)"><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className={smallInputClass} placeholder="e.g. Passport scan is blurry — please re-upload" /></Field>
            <div className="mt-3 flex flex-wrap gap-2">
              {["pending_review", "needs_correction"].includes(b.status) && <button type="button" disabled={setStatus.isPending} onClick={() => setStatus.mutate("approved")} className={`${chipButton} bg-success/10 text-success`}>Approve</button>}
              {["pending_review", "approved"].includes(b.status) && <button type="button" disabled={setStatus.isPending} onClick={() => setStatus.mutate("needs_correction")} className={`${chipButton} bg-warning/10 text-warning`}>Request correction</button>}
              {["pending_review", "needs_correction", "approved"].includes(b.status) && <button type="button" disabled={setStatus.isPending} onClick={() => setStatus.mutate("rejected")} className={`${chipButton} bg-destructive/10 text-destructive`}>Reject</button>}
              {["needs_correction", "approved", "confirmed"].includes(b.status) && <button type="button" disabled={setStatus.isPending} onClick={() => { if (confirm("Cancel this booking?")) setStatus.mutate("cancelled"); }} className={`${chipButton} border border-border text-foreground`}>Cancel booking</button>}
            </div></div>
        </div>)}
    </Modal>
  );
}

export function AdminBookings({ familiesOnly = false }: { familiesOnly?: boolean }) {
  const [q, setQ] = useState(""); const [status, setStatus] = useState(""); const [open, setOpen] = useState<string | null>(null);
  const list = useData(["admin-bookings", q, status], () => adminBookingsFn({ data: { ...(q ? { q } : {}), ...(status ? { status } : {}) } }));
  const rows = (list.data ?? []).filter((b) => !familiesOnly || b.pilgrimCount > 1);
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title={familiesOnly ? "Family & Groups" : "Bookings"} copy={familiesOnly ? "Bookings with more than one traveller. Open a booking to assign it to a travel group." : "Review, approve and manage every booking."} />
      <Section title={familiesOnly ? "Family bookings" : "Booking management"} action={<div className="flex flex-col gap-2 sm:flex-row"><select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 rounded-full border border-input bg-background px-3 text-xs"><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}</select><label className="relative block"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or reference" className="h-10 w-full rounded-full border border-input bg-background pl-9 pr-4 text-xs outline-hidden focus:ring-2 focus:ring-ring sm:w-56" /></label></div>}>
        {list.isLoading ? <Spinner /> : list.error ? <ErrorNote error={list.error} /> : (
          <DataTable head={["Reference", "Lead pilgrim", "Package", "Pilgrims", "Paid / Total", "Group", "Status", "Actions"]} empty={rows.length === 0}>{rows.map((b) => (
            <Tr key={b.id}><Td strong>{b.reference}</Td><Td>{b.leadName}</Td><Td className="text-muted-foreground">{b.packageName} · {b.season}</Td><Td>{b.pilgrimCount}</Td><Td>{money(b.paidMinor, b.currency)} / {money(b.totalMinor, b.currency)}</Td><Td className="text-muted-foreground">{b.groupName ?? "—"}</Td><Td><StatusBadge>{b.status}</StatusBadge></Td><Td className="text-right"><button type="button" onClick={() => setOpen(b.id)} className={`${chipButton} border border-border text-foreground`}>Manage</button></Td></Tr>))}</DataTable>)}
      </Section>
      {open && <BookingManager id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

export function AdminPilgrims() {
  const [q, setQ] = useState("");
  const list = useData(["admin-pilgrims", q], () => adminPilgrimsFn({ data: q ? { q } : {} }));
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title="Pilgrims" copy="Everyone travelling on an active booking." />
      <Section title="Pilgrim directory" action={<label className="relative block"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, reference or passport" className="h-10 w-full rounded-full border border-input bg-background pl-9 pr-4 text-xs outline-hidden focus:ring-2 focus:ring-ring sm:w-64" /></label>}>
        {list.isLoading ? <Spinner /> : list.error ? <ErrorNote error={list.error} /> : <DataTable head={["Name", "Booking", "Package", "Group", "Passport", "Docs approved", "Status"]} empty={list.data?.length === 0}>{list.data?.map((p) => <Tr key={p.id}><Td strong>{p.fullName}</Td><Td>{p.reference}</Td><Td className="text-muted-foreground">{p.packageName}</Td><Td className="text-muted-foreground">{p.groupName ?? "—"}</Td><Td className="text-muted-foreground">{p.passportNumber ?? "—"}</Td><Td>{p.approvedDocs}</Td><Td><StatusBadge>{p.status}</StatusBadge></Td></Tr>)}</DataTable>}
      </Section>
    </div>
  );
}

/* ───────── Documents ───────── */
export function AdminDocuments() {
  const [status, setStatus] = useState<"" | "pending" | "approved" | "needs_correction">("pending");
  const list = useData(["admin-documents", status], () => adminDocumentsFn({ data: status ? { status } : {} }));
  const [reject, setReject] = useState<{ id: string; note: string } | null>(null);
  const invalidate = [["admin-documents"], ["admin-dashboard"], ["admin-booking"]];
  const review = useAction((v: { id: string; status: "approved" | "needs_correction" | "pending"; note?: string }) => reviewDocumentFn({ data: v }), { success: "Document updated.", invalidate, onSuccess: () => setReject(null) });
  const view = async (id: string) => { try { const { url } = await getDocumentLinkFn({ data: { id } }); window.open(url, "_blank", "noopener"); } catch (e) { toast.error(errorMessage(e)); } };
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title="Document Verification" copy="Open each file through a short-lived secure link, then approve it or ask for a re-upload. Every view is logged." />
      <Section title="Review queue" action={<select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="h-10 rounded-full border border-input bg-background px-3 text-xs"><option value="pending">Pending</option><option value="needs_correction">Needs correction</option><option value="approved">Approved</option><option value="">All</option></select>}>
        {list.isLoading ? <Spinner /> : list.error ? <ErrorNote error={list.error} /> : <DataTable head={["Booking", "Pilgrim", "Document", "Uploaded", "Status", "Actions"]} empty={list.data?.length === 0}>{list.data?.map((d) => (
          <Tr key={d.id}><Td strong>{d.reference}</Td><Td>{d.memberName}</Td><Td>{docLabel(d.type)}<span className="block text-[10px] text-muted-foreground">{d.originalName}</span></Td><Td className="text-muted-foreground">{formatDateTime(d.createdAt)}</Td><Td><StatusBadge>{d.status}</StatusBadge></Td>
            <Td className="text-right"><div className="flex flex-wrap justify-end gap-1.5"><button type="button" onClick={() => void view(d.id)} className={`${chipButton} border border-border text-foreground`}>View</button>{d.status !== "approved" && <button type="button" onClick={() => review.mutate({ id: d.id, status: "approved" })} className={`${chipButton} bg-success/10 text-success`}>Approve</button>}{d.status !== "needs_correction" && <button type="button" onClick={() => setReject({ id: d.id, note: "" })} className={`${chipButton} bg-muted text-muted-foreground`}>Request correction</button>}</div></Td></Tr>))}</DataTable>}
      </Section>
      {reject && <Modal title="Request correction" onClose={() => setReject(null)}><form onSubmit={(e) => { e.preventDefault(); review.mutate({ id: reject.id, status: "needs_correction", note: reject.note }); }} className="grid gap-4"><Field label="What should the pilgrim fix?"><input required autoFocus minLength={3} value={reject.note} onChange={(e) => setReject({ ...reject, note: e.target.value })} className={smallInputClass} placeholder="Photo is blurry — please upload a clearer scan" /></Field><div className="flex justify-end gap-2"><button type="button" onClick={() => setReject(null)} className={outlineButton}>Cancel</button><button type="submit" className={primaryButton}>Send</button></div></form></Modal>}
    </div>
  );
}

/* ───────── Payments / installments / refunds ───────── */
export function AdminPayments() {
  const list = useData(["admin-payments"], () => adminPaymentsFn());
  return (
    <div className="grid gap-6"><PageHeading eyebrow={EYEBROW} title="Payments" copy="Verified gateway payments and manually recorded receipts." />
      <Section title="Transactions">{list.isLoading ? <Spinner /> : list.error ? <ErrorNote error={list.error} /> : <DataTable head={["Receipt", "Booking", "Pilgrim", "For", "Amount", "Via", "Status"]} empty={list.data?.length === 0}>{list.data?.map((p) => <Tr key={p.id}><Td strong>{p.receiptNo ?? "—"}</Td><Td>{p.reference}</Td><Td>{p.leadName}</Td><Td className="text-muted-foreground">{p.installmentLabel ?? "—"}</Td><Td>{money(p.amountMinor, p.currency)}</Td><Td className="text-muted-foreground">{p.gateway === "mock" ? "test gateway" : p.gateway}{p.method ? ` · ${p.method}` : ""}<span className="block text-[10px]">{formatDateTime(p.paidAt ?? p.createdAt)}</span></Td><Td><StatusBadge>{p.status}</StatusBadge></Td></Tr>)}</DataTable>}</Section></div>
  );
}

export function AdminInstallments() {
  const list = useData(["admin-installments"], () => adminInstallmentsFn());
  return (
    <div className="grid gap-6"><PageHeading eyebrow={EYEBROW} title="Installments" copy="All scheduled payments, soonest due first. Record offline payments from the booking screen." />
      <Section title="Payment schedule">{list.isLoading ? <Spinner /> : list.error ? <ErrorNote error={list.error} /> : <DataTable head={["Booking", "Pilgrim", "Installment", "Due", "Paid / Amount", "Status"]} empty={list.data?.length === 0}>{list.data?.map((i) => <Tr key={i.id}><Td strong>{i.reference}</Td><Td>{i.leadName}</Td><Td>{i.label}</Td><Td>{formatDate(i.dueDate)}</Td><Td>{money(i.paidMinor, i.currency)} / {money(i.amountMinor, i.currency)}</Td><Td><StatusBadge>{i.view === "due_soon" ? "Due soon" : i.view === "overdue" ? "Overdue" : i.view === "paid" ? "Paid" : "Upcoming"}</StatusBadge></Td></Tr>)}</DataTable>}</Section></div>
  );
}

export function AdminRefunds() {
  const q = useData(["admin-refunds"], () => adminRefundsFn());
  const [form, setForm] = useState({ paymentId: "", amount: "", reason: "" });
  const invalidate = [["admin-refunds"], ["admin-payments"], ["admin-installments"], ["admin-dashboard"]];
  const create = useAction(() => createRefundFn({ data: { paymentId: form.paymentId, reason: form.reason, ...(form.amount ? { amount: Number(form.amount) } : {}) } }), { success: "Refund request created.", invalidate, onSuccess: () => setForm({ paymentId: "", amount: "", reason: "" }) });
  const process = useAction((v: { id: string; decision: "process" | "reject" }) => processRefundFn({ data: v }), { success: "Refund updated.", invalidate });
  return (
    <div className="grid gap-6"><PageHeading eyebrow={EYEBROW} title="Refunds" copy="Create a refund against a verified payment, then process it. Razorpay payments are refunded through the gateway." />
      <Section title="New refund"><form onSubmit={(e) => { e.preventDefault(); create.mutate(undefined); }} className="grid gap-3 sm:grid-cols-[1.4fr_.6fr_1.4fr_auto] sm:items-end">
        <Field label="Payment"><select required value={form.paymentId} onChange={(e) => setForm({ ...form, paymentId: e.target.value })} className={smallInputClass}><option value="">Select a payment…</option>{q.data?.payments.map((p) => <option key={p.id} value={p.id}>{p.reference} · {p.receiptNo ?? ""} · up to {money(p.refundableMinor, p.currency)}</option>)}</select></Field>
        <Field label="Amount (blank = full)"><input type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={smallInputClass} /></Field>
        <Field label="Reason"><input required minLength={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className={smallInputClass} /></Field><button type="submit" disabled={create.isPending} className={primaryButton}>Create</button></form></Section>
      <Section title="Refund requests">{q.isLoading ? <Spinner /> : q.error ? <ErrorNote error={q.error} /> : <DataTable head={["Booking", "Pilgrim", "Amount", "Reason", "Status", "Actions"]} empty={q.data?.refunds.length === 0}>{q.data?.refunds.map((r) => <Tr key={r.id}><Td strong>{r.reference}</Td><Td>{r.leadName}</Td><Td>{money(r.amountMinor, r.currency)}</Td><Td className="text-muted-foreground">{r.reason}</Td><Td><StatusBadge>{r.status}</StatusBadge></Td><Td className="text-right">{r.status === "requested" && <div className="flex justify-end gap-1.5"><button type="button" onClick={() => { if (confirm("Process this refund? Gateway payments are refunded immediately.")) process.mutate({ id: r.id, decision: "process" }); }} className={`${chipButton} bg-success/10 text-success`}>Process</button><button type="button" onClick={() => process.mutate({ id: r.id, decision: "reject" })} className={`${chipButton} bg-muted text-muted-foreground`}>Reject</button></div>}</Td></Tr>)}</DataTable>}</Section></div>
  );
}

/* ───────── Announcements, support ───────── */
export function AdminNotifications() {
  const hist = useData(["admin-announcements"], () => adminAnnouncementsFn());
  const lookups = useData(["admin-lookups"], () => adminLookupsFn());
  const [form, setForm] = useState({ groupId: "", title: "", body: "" });
  const send = useAction(() => sendAnnouncementFn({ data: { groupId: form.groupId || null, title: form.title, body: form.body } }), { success: (r) => `Sent to ${r.recipients} pilgrim(s).`, invalidate: [["admin-announcements"]], onSuccess: () => setForm({ groupId: "", title: "", body: "" }) });
  return (
    <div className="grid gap-6"><PageHeading eyebrow={EYEBROW} title="Notifications" copy="Send an announcement to every pilgrim, or to one travel group." />
      <Section title="New announcement"><form onSubmit={(e) => { e.preventDefault(); send.mutate(undefined); }} className="grid gap-4 sm:grid-cols-2">
        <Field label="Audience"><select value={form.groupId} onChange={(e) => setForm({ ...form, groupId: e.target.value })} className={smallInputClass}><option value="">All approved pilgrims</option>{lookups.data?.groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select></Field>
        <Field label="Title"><input required minLength={3} maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={smallInputClass} /></Field>
        <Field label="Message" className="sm:col-span-2"><textarea required minLength={3} maxLength={1000} rows={3} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className="rounded-lg border border-input bg-background p-3 text-sm font-normal outline-hidden focus:ring-2 focus:ring-ring" /></Field>
        <div><button type="submit" disabled={send.isPending} className={primaryButton}>{send.isPending ? "Sending…" : "Send announcement"}</button></div></form></Section>
      <Section title="Sent announcements">{hist.isLoading ? <Spinner /> : hist.data?.length ? <div className="grid gap-3">{hist.data.map((a) => <div key={a.id} className="rounded-xl border border-border p-3"><p className="text-sm font-semibold text-foreground">{a.title}</p><p className="mt-1 text-xs text-muted-foreground">{a.body}</p><p className="mt-2 text-[10px] text-muted-foreground">{a.audience} · {formatDateTime(a.createdAt)}</p></div>)}</div> : <p className="py-6 text-center text-sm text-muted-foreground">Nothing sent yet.</p>}</Section></div>
  );
}

export function AdminSupport() {
  const list = useData(["admin-tickets"], () => adminTicketsFn());
  const [reply, setReply] = useState<{ id: string; text: string; status: "in_progress" | "resolved"; subject: string; message: string } | null>(null);
  const send = useAction((r: NonNullable<typeof reply>) => replyTicketFn({ data: { id: r.id, reply: r.text, status: r.status } }), { success: "Reply sent.", invalidate: [["admin-tickets"], ["admin-dashboard"]], onSuccess: () => setReply(null) });
  return (
    <div className="grid gap-6"><PageHeading eyebrow={EYEBROW} title="Support Tickets" copy="Pilgrim questions and requests." />
      <Section title="Tickets">{list.isLoading ? <Spinner /> : list.error ? <ErrorNote error={list.error} /> : list.data?.length ? <div className="grid gap-3">{list.data.map((t) => <div key={t.id} className="rounded-xl border border-border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-semibold text-foreground">{t.subject}</p><p className="mt-1 text-[11px] text-muted-foreground">{t.fullName} · {t.email} · {t.topic} · {formatDateTime(t.createdAt)}</p></div><StatusBadge>{t.status}</StatusBadge></div><p className="mt-3 text-xs leading-5 text-foreground">{t.message}</p>{t.reply && <p className="mt-3 rounded-lg bg-primary/5 p-3 text-xs leading-5"><b className="text-primary">Your reply: </b>{t.reply}</p>}<button type="button" onClick={() => setReply({ id: t.id, text: t.reply ?? "", status: "resolved", subject: t.subject, message: t.message })} className={`${outlineButton} mt-3`}>{t.reply ? "Edit reply" : "Reply"}</button></div>)}</div> : <EmptyState title="No tickets yet" />}</Section>
      {reply && <Modal title={`Reply: ${reply.subject}`} onClose={() => setReply(null)}><form onSubmit={(e) => { e.preventDefault(); send.mutate(reply); }} className="grid gap-4"><p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">{reply.message}</p><Field label="Your reply"><textarea required minLength={2} maxLength={2000} rows={4} value={reply.text} onChange={(e) => setReply({ ...reply, text: e.target.value })} className="rounded-lg border border-input bg-background p-3 text-sm font-normal outline-hidden focus:ring-2 focus:ring-ring" /></Field><Field label="Status after reply"><select value={reply.status} onChange={(e) => setReply({ ...reply, status: e.target.value as "resolved" })} className={smallInputClass}><option value="resolved">Resolved</option><option value="in_progress">In progress</option></select></Field><div className="flex justify-end gap-2"><button type="button" onClick={() => setReply(null)} className={outlineButton}>Cancel</button><button type="submit" disabled={send.isPending} className={primaryButton}>Send reply</button></div></form></Modal>}
    </div>
  );
}

/* ───────── Reports ───────── */
const csvCell = (value: unknown) => { let s = String(value ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replaceAll('"', '""')}"`; }; // neutralise spreadsheet formulas
export function AdminReports() {
  const [busy, setBusy] = useState(false);
  const exportCsv = async () => {
    setBusy(true);
    try {
      const rows = await adminReportFn();
      const header = ["Reference", "Lead pilgrim", "Email", "Package", "Season", "Pilgrims", "Total", "Paid", "Status", "Group", "Created"];
      const keys = ["reference", "lead", "email", "package", "season", "pilgrims", "total", "paid", "status", "group", "created"];
      const csv = [header, ...rows.map((r) => keys.map((k) => r[k] ?? ""))].map((row) => row.map(csvCell).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: `hajjease-bookings-${new Date().toISOString().slice(0, 10)}.csv` });
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
      toast.success(`Exported ${rows.length} bookings.`);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <div className="grid gap-6"><PageHeading eyebrow={EYEBROW} title="Reports & Analytics" copy="Export live booking data. Exports are recorded in the audit log." />
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center"><div><h2 className="text-sm font-semibold text-foreground">Bookings report</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">Every booking with lead pilgrim, package, totals paid and status. Opens in Excel.</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => void exportCsv()} className={outlineButton}><FileText className="size-4 text-primary" />Export Excel-compatible CSV</button><button type="button" onClick={() => window.print()} className={primaryButton}><FileText className="size-4" />Print / save PDF</button></div></section>
      <Link to="/admin/$section" params={{ section: "dashboard" }} className="inline-flex w-fit items-center gap-2 text-xs font-semibold text-primary"><Activity className="size-4" />Open live dashboard</Link>
    </div>
  );
}

/* ───────── Staff, settings, audit ───────── */
export function AdminStaff() {
  const q = useData(["admin-staff"], () => adminStaffFn());
  const [form, setForm] = useState({ fullName: "", email: "" }); const [invite, setInvite] = useState<string | null>(null); const [assign, setAssign] = useState<Record<string, string>>({});
  const invalidate = [["admin-staff"], ["admin-list", "groups"]];
  const create = useAction(() => createStaffFn({ data: form }), { success: "Staff account created.", invalidate, onSuccess: (r) => { setInvite(r.inviteUrl); setForm({ fullName: "", email: "" }); } });
  const doAssign = useAction((v: { staffId: string; groupId: string; remove?: boolean }) => assignStaffFn({ data: { ...v, role: "leader" } }), { success: "Assignments updated.", invalidate });
  const status = useAction((v: { userId: string; status: "active" | "disabled" }) => setUserStatusFn({ data: v }), { success: "Updated.", invalidate });
  return (
    <div className="grid gap-6"><PageHeading eyebrow={EYEBROW} title="Staff Management" copy="Create staff accounts and assign them to travel groups. Staff only ever see their assigned groups." />
      <Section title="Invite a staff member"><form onSubmit={(e) => { e.preventDefault(); create.mutate(undefined); }} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"><Field label="Full name"><input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className={smallInputClass} /></Field><Field label="Email"><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={smallInputClass} /></Field><button type="submit" disabled={create.isPending} className={primaryButton}>Create & invite</button></form>
        {invite && <p className="mt-3 break-all rounded-lg bg-accent/15 p-3 text-xs text-foreground"><b>One-time password setup link</b> (also emailed if email is configured; valid 72 hours): <span className="select-all">{invite}</span></p>}</Section>
      <Section title="Team">{q.isLoading ? <Spinner /> : q.error ? <ErrorNote error={q.error} /> : <div className="grid gap-3">{q.data?.staff.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No staff accounts yet.</p>}{q.data?.staff.map((s) => (
        <div key={s.id} className="rounded-xl border border-border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-semibold text-foreground">{s.fullName}</p><p className="mt-1 text-[11px] text-muted-foreground">{s.email} · last sign-in {s.lastLoginAt ? formatDateTime(s.lastLoginAt) : "never"}</p></div><div className="flex items-center gap-2"><StatusBadge>{s.status}</StatusBadge><button type="button" onClick={() => status.mutate({ userId: s.id, status: s.status === "active" ? "disabled" : "active" })} className={`${chipButton} border border-border text-foreground`}>{s.status === "active" ? "Disable" : "Enable"}</button></div></div>
          <div className="mt-3 flex flex-wrap items-center gap-2">{s.assignments.map((a) => <span key={a.groupId} className="inline-flex items-center gap-1.5 rounded-full bg-primary/8 px-3 py-1 text-[11px] font-semibold text-primary">{a.group}<button type="button" aria-label={`Unassign ${a.group}`} onClick={() => doAssign.mutate({ staffId: s.id, groupId: a.groupId, remove: true })}>×</button></span>)}{s.assignments.length === 0 && <span className="text-[11px] text-muted-foreground">No groups assigned</span>}
            <select value={assign[s.id] ?? ""} onChange={(e) => { const groupId = e.target.value; if (groupId) { doAssign.mutate({ staffId: s.id, groupId }); setAssign({ ...assign, [s.id]: "" }); } }} className="h-8 rounded-full border border-input bg-background px-2 text-[11px]"><option value="">+ Assign group</option>{q.data?.groups.filter((g) => !s.assignments.some((a) => a.groupId === g.id)).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></div></div>))}</div>}</Section></div>
  );
}

export function AdminSettings() {
  const client = useQueryClient();
  const q = useData(["admin-settings"], () => getSettingsFn());
  const outbox = useData(["admin-outbox"], () => adminEmailOutboxFn());
  const [form, setForm] = useState<{ name: string; email: string; phone: string; address: string; emergencyPhone: string } | null>(null);
  const agency = form ?? q.data?.agency;
  const save = useAction((f: NonNullable<typeof form>) => saveSettingsFn({ data: f }), { success: "Settings saved.", onSuccess: () => { void client.invalidateQueries({ queryKey: ["admin-settings"] }); } });
  if (q.isLoading) return <Spinner />;
  if (q.error || !agency || !q.data) return <ErrorNote error={q.error} />;
  const set = (k: keyof typeof agency) => (e: { target: { value: string } }) => setForm({ ...agency, [k]: e.target.value });
  const modeLabel = { razorpay: "Razorpay (live keys configured)", mock: "Test gateway (no real money — add Razorpay keys)", off: "Disabled — Razorpay keys missing" }[q.data.paymentMode];
  return (
    <div className="grid gap-6"><PageHeading eyebrow={EYEBROW} title="Settings" copy="Agency details shown on the public Contact page, and the status of connected services." />
      <Section title="Agency details"><form onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(agency); }} className="grid gap-4 sm:grid-cols-2"><Field label="Agency name"><input required value={agency.name} onChange={set("name")} className={smallInputClass} /></Field><Field label="Public email"><input type="email" value={agency.email} onChange={set("email")} className={smallInputClass} /></Field><Field label="Phone"><input value={agency.phone} onChange={set("phone")} className={smallInputClass} /></Field><Field label="Emergency phone (shown to staff)"><input value={agency.emergencyPhone} onChange={set("emergencyPhone")} className={smallInputClass} /></Field><Field label="Address" className="sm:col-span-2"><input value={agency.address} onChange={set("address")} className={smallInputClass} /></Field><div><button type="submit" disabled={save.isPending} className={primaryButton}>Save settings</button></div></form></Section>
      <Section title="Connected services" subtitle="Configured with environment variables on your server"><dl className="grid gap-3 text-xs sm:grid-cols-3"><div className="rounded-xl border border-border p-3"><dt className="text-muted-foreground">Payments</dt><dd className="mt-1 font-semibold text-foreground">{modeLabel}</dd></div><div className="rounded-xl border border-border p-3"><dt className="text-muted-foreground">Email</dt><dd className="mt-1 font-semibold text-foreground">{q.data.emailConfigured ? "Resend connected" : "Not configured — emails are logged below"}</dd></div><div className="rounded-xl border border-border p-3"><dt className="text-muted-foreground">Document storage</dt><dd className="mt-1 font-semibold text-foreground">{q.data.storage}</dd></div></dl></Section>
      <Section title="Recent emails" subtitle="Useful while email is not configured: reset and verification links appear in the server log / outbox">{outbox.data?.length ? <DataTable head={["To", "Subject", "Status", "When"]}>{outbox.data.map((m) => <Tr key={m.id}><Td>{m.to}</Td><Td>{m.subject}</Td><Td><StatusBadge>{m.status === "logged" ? "Pending" : m.status === "sent" ? "Complete" : "Failed"}</StatusBadge></Td><Td className="text-muted-foreground">{formatDateTime(m.createdAt)}</Td></Tr>)}</DataTable> : <p className="py-4 text-center text-sm text-muted-foreground">No emails yet.</p>}</Section></div>
  );
}

export function AdminAudit() {
  const q = useData(["admin-audit"], () => adminAuditFn());
  return (
    <div className="grid gap-6"><PageHeading eyebrow={EYEBROW} title="Audit Logs" copy="Important actions by staff and administrators, newest first." />
      <Section title="Latest 200 events">{q.isLoading ? <Spinner /> : q.error ? <ErrorNote error={q.error} /> : <DataTable head={["When", "Who", "Action", "Entity", "IP"]} empty={q.data?.length === 0}>{q.data?.map((a) => <Tr key={a.id}><Td className="text-muted-foreground">{formatDateTime(a.createdAt)}</Td><Td>{a.actor}<span className="block text-[10px] text-muted-foreground">{a.actorRole}</span></Td><Td strong>{a.action}</Td><Td className="text-muted-foreground">{a.entity ?? "—"}</Td><Td className="text-muted-foreground">{a.ip ?? "—"}</Td></Tr>)}</DataTable>}</Section></div>
  );
}
