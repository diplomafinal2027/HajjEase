import { CalendarDays, CheckCircle2, Headphones, Phone, Users } from "lucide-react";
import { useState, type FormEvent } from "react";

import { useAction, useData } from "../../lib/api";
import { formatDate, formatDateTime } from "../../lib/format";
import {
  createIncidentFn, listIncidentsFn, markAttendanceFn, postAnnouncementFn, staffAnnouncementsFn, staffDashboardFn, staffEmergencyFn, staffItineraryFn, staffPilgrimsFn,
} from "../../server/staff.fn";
import { DataTable, EmptyState, ErrorNote, Field, MetricCard, PageHeading, Section, Spinner, StatusBadge, Td, Tr, chipButton, inputClass, primaryButton, smallInputClass } from "../ui-kit";

const EYEBROW = "HajjEase staff";
const textareaClass = "rounded-xl border border-input bg-background p-3 text-sm font-normal outline-hidden focus:ring-2 focus:ring-ring";

export function StaffDashboard() {
  const q = useData(["staff-dashboard"], () => staffDashboardFn());
  if (q.isLoading) return <Spinner />;
  if (q.error || !q.data) return <ErrorNote error={q.error} />;
  const { groups, today, totals, fullName } = q.data;
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title={`Welcome, ${fullName.split(" ")[0]}`} copy="Your assigned groups and today's plan." />
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard label="Pilgrims in your groups" value={String(totals.pilgrims)} icon={Users} />
        <MetricCard label="Marked present today" value={String(totals.present)} icon={CheckCircle2} />
        <MetricCard label="Open incidents" value={String(totals.attention)} icon={Headphones} />
      </div>
      <Section title="Assigned groups">
        {groups.length === 0 ? <EmptyState icon={Users} title="No groups assigned yet" copy="An administrator will assign you to a travel group." /> : (
          <div className="grid gap-3 sm:grid-cols-2">{groups.map((g) => (
            <div key={g.id} className="rounded-xl border border-border p-4">
              <div className="flex items-start justify-between gap-2"><p className="font-semibold text-foreground">{g.name}</p><StatusBadge>{g.role}</StatusBadge></div>
              <p className="mt-1 text-xs text-muted-foreground">{g.label ?? "Departure not set"}</p>
              <p className="mt-3 text-xs text-muted-foreground">{g.pilgrims} pilgrims · {g.present} present today · {g.openIncidents} open incidents</p>
            </div>))}</div>
        )}
      </Section>
      <Section title="Today's schedule">
        {today.length === 0 ? <EmptyState icon={CalendarDays} title="Nothing scheduled for today" /> : (
          <ul className="grid gap-2">{today.map((i) => <li key={i.id} className="flex gap-3 rounded-xl border border-border p-3 text-sm"><span className="w-14 shrink-0 font-semibold text-primary">{i.startTime ?? "—"}</span><span><b className="text-foreground">{i.title}</b>{i.location && <span className="block text-xs text-muted-foreground">{i.location}</span>}</span></li>)}</ul>
        )}
      </Section>
    </div>
  );
}

export function StaffGroups() {
  const q = useData(["staff-dashboard"], () => staffDashboardFn());
  if (q.isLoading) return <Spinner />;
  if (q.error || !q.data) return <ErrorNote error={q.error} />;
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title="Assigned groups" copy="Groups you look after and their status today." />
      <Section title="Groups">
        <DataTable head={["Group", "Departure", "Your role", "Pilgrims", "Present today", "Open incidents"]} empty={q.data.groups.length === 0}>
          {q.data.groups.map((g) => <Tr key={g.id}><Td strong>{g.name}</Td><Td>{g.label ?? "—"}</Td><Td>{g.role}</Td><Td>{g.pilgrims}</Td><Td>{g.present}</Td><Td>{g.openIncidents}</Td></Tr>)}
        </DataTable>
      </Section>
    </div>
  );
}

export function StaffPilgrims({ attendance = false, title }: { attendance?: boolean; title?: string }) {
  const [search, setSearch] = useState("");
  const [groupId, setGroupId] = useState("");
  const groups = useData(["staff-dashboard"], () => staffDashboardFn());
  const q = useData(["staff-pilgrims", search, groupId], () => staffPilgrimsFn({ data: { ...(groupId ? { groupId } : {}), ...(search ? { q: search } : {}) } }));
  const mark = useAction((i: { memberId: string; status: "present" | "absent" }) => markAttendanceFn({ data: i }), { invalidate: [["staff-pilgrims"], ["staff-dashboard"]] });
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title={title ?? (attendance ? "Attendance" : "Pilgrim directory")} copy={attendance ? "Mark who is present today. Changes are saved immediately." : "Contact and emergency details for pilgrims in your groups."} />
      <Section title="Filter">
        <div className="grid gap-3 sm:grid-cols-2">
          <input aria-label="Search pilgrims" placeholder="Search name or booking reference" value={search} onChange={(e) => setSearch(e.target.value)} className={smallInputClass} />
          <select aria-label="Group" value={groupId} onChange={(e) => setGroupId(e.target.value)} className={smallInputClass}><option value="">All my groups</option>{groups.data?.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
        </div>
      </Section>
      <Section title="Pilgrims">
        {q.isLoading ? <Spinner /> : q.error ? <ErrorNote error={q.error} /> : (
          <DataTable head={attendance ? ["Name", "Group", "Room", "Today", "Mark"] : ["Name", "Group", "Room", "Phone", "Emergency contact"]} empty={q.data?.length === 0}>
            {q.data?.map((m) => attendance ? (
              <Tr key={m.id}><Td strong>{m.fullName}<span className="block text-[10px] font-normal text-muted-foreground">{m.reference}</span></Td><Td>{m.groupName}</Td><Td>{m.room ?? "—"}</Td>
                <Td>{m.todayStatus ? <StatusBadge>{m.todayStatus}</StatusBadge> : <span className="text-muted-foreground">Not marked</span>}</Td>
                <Td><div className="flex gap-1.5">
                  <button type="button" disabled={mark.isPending} onClick={() => mark.mutate({ memberId: m.id, status: "present" })} className={`${chipButton} bg-primary/10 text-primary`}>Present</button>
                  <button type="button" disabled={mark.isPending} onClick={() => mark.mutate({ memberId: m.id, status: "absent" })} className={`${chipButton} bg-destructive/10 text-destructive`}>Absent</button></div></Td></Tr>
            ) : (
              <Tr key={m.id}><Td strong>{m.fullName}<span className="block text-[10px] font-normal text-muted-foreground">{m.reference} · {m.relation}</span></Td><Td>{m.groupName}</Td><Td>{m.room ?? "—"}</Td><Td>{m.phone ?? m.leadPhone ?? "—"}</Td>
                <Td>{m.emergencyName ? <>{m.emergencyName}<span className="block text-[10px] text-muted-foreground">{m.emergencyPhone ?? ""}</span></> : "—"}</Td></Tr>
            ))}
          </DataTable>
        )}
      </Section>
    </div>
  );
}

export function StaffItinerary() {
  const q = useData(["staff-itinerary"], () => staffItineraryFn());
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title="Itinerary" copy="Schedule for the groups you look after." />
      <Section title="Schedule">
        {q.isLoading ? <Spinner /> : q.error ? <ErrorNote error={q.error} /> : (
          <DataTable head={["Date", "Time", "Activity", "Location", "Group"]} empty={q.data?.length === 0}>
            {q.data?.map((i) => <Tr key={i.id}><Td>{formatDate(i.dayDate)}</Td><Td>{i.startTime ?? "—"}</Td><Td strong>{i.title}{i.notes && <span className="block text-[10px] font-normal text-muted-foreground">{i.notes}</span>}</Td><Td>{i.location ?? "—"}</Td><Td>{i.groupName}</Td></Tr>)}
          </DataTable>
        )}
      </Section>
    </div>
  );
}

export function StaffEmergency() {
  const q = useData(["staff-emergency"], () => staffEmergencyFn());
  if (q.isLoading) return <Spinner />;
  if (q.error || !q.data) return <ErrorNote error={q.error} />;
  const { agency, team } = q.data;
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title="Emergency contacts" copy="Numbers to use when something needs urgent attention." />
      <Section title={agency.name}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border p-4"><p className="text-xs text-muted-foreground">Emergency line</p><p className="mt-1 flex items-center gap-2 text-lg font-semibold text-foreground"><Phone className="size-4 text-primary" />{agency.emergencyPhone || "Not set"}</p></div>
          <div className="rounded-xl border border-border p-4"><p className="text-xs text-muted-foreground">Office</p><p className="mt-1 text-sm font-semibold text-foreground">{agency.phone || "Not set"}</p><p className="text-xs text-muted-foreground">{agency.email}</p></div>
        </div>
      </Section>
      <Section title="Your group team">
        <DataTable head={["Name", "Group", "Phone"]} empty={team.length === 0}>{team.map((t, i) => <Tr key={i}><Td strong>{t.fullName}</Td><Td>{t.groupName}</Td><Td>{t.phone ?? "—"}</Td></Tr>)}</DataTable>
      </Section>
    </div>
  );
}

export function StaffAnnouncements() {
  const q = useData(["staff-announcements"], () => staffAnnouncementsFn());
  const [form, setForm] = useState({ groupId: "", title: "", body: "" });
  const post = useAction((i: typeof form) => postAnnouncementFn({ data: i }), { success: (o) => `Sent to ${o.recipients} pilgrim account(s).`, invalidate: [["staff-announcements"]], onSuccess: () => setForm({ groupId: form.groupId, title: "", body: "" }) });
  const submit = (e: FormEvent) => { e.preventDefault(); post.mutate(form); };
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title="Announcements" copy="Send an update to pilgrims in one of your groups." />
      <Section title="New announcement">
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Group"><select required value={form.groupId} onChange={(e) => setForm({ ...form, groupId: e.target.value })} className={inputClass}><option value="">Select group</option>{q.data?.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
          <Field label="Title"><input required minLength={3} maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputClass} /></Field>
          <Field label="Message" className="sm:col-span-2"><textarea required minLength={3} maxLength={1000} rows={3} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className={textareaClass} /></Field>
          <div><button type="submit" disabled={post.isPending} className={primaryButton}>{post.isPending ? "Sending…" : "Send announcement"}</button></div>
        </form>
      </Section>
      <Section title="Recent announcements">
        {q.isLoading ? <Spinner /> : q.error ? <ErrorNote error={q.error} /> : q.data?.items.length ? (
          <div className="grid gap-3">{q.data.items.map((a) => <div key={a.id} className="rounded-xl border border-border p-4"><div className="flex justify-between gap-3"><p className="text-sm font-semibold text-foreground">{a.title}</p><span className="text-[11px] text-muted-foreground">{a.audience} · {formatDateTime(a.createdAt)}</span></div><p className="mt-2 text-xs leading-5 text-muted-foreground">{a.body}</p></div>)}</div>
        ) : <EmptyState title="No announcements yet" />}
      </Section>
    </div>
  );
}

const CATEGORIES = ["Health and wellbeing", "Travel disruption", "Lost item", "Other"] as const;

export function StaffIncidents() {
  const q = useData(["staff-incidents"], () => listIncidentsFn());
  const blank = { groupId: "", category: "Health and wellbeing" as (typeof CATEGORIES)[number], memberRef: "", details: "" };
  const [form, setForm] = useState(blank);
  const create = useAction((i: typeof form) => createIncidentFn({ data: { groupId: i.groupId, category: i.category, details: i.details, ...(i.memberRef ? { memberRef: i.memberRef } : {}) } }), { success: "Incident reported to the office.", invalidate: [["staff-incidents"], ["staff-dashboard"]], onSuccess: () => setForm({ ...blank, groupId: form.groupId }) });
  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(form); };
  return (
    <div className="grid gap-6">
      <PageHeading eyebrow={EYEBROW} title="Incident reports" copy="Report anything the office should know about. Administrators are notified straight away." />
      <Section title="New report">
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Group"><select required value={form.groupId} onChange={(e) => setForm({ ...form, groupId: e.target.value })} className={inputClass}><option value="">Select group</option>{q.data?.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
          <Field label="Category"><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as (typeof CATEGORIES)[number] })} className={inputClass}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Pilgrim or booking reference (optional)" className="sm:col-span-2"><input maxLength={60} value={form.memberRef} onChange={(e) => setForm({ ...form, memberRef: e.target.value })} className={inputClass} /></Field>
          <Field label="What happened?" className="sm:col-span-2"><textarea required minLength={5} maxLength={2000} rows={4} value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} className={textareaClass} /></Field>
          <div><button type="submit" disabled={create.isPending} className={primaryButton}>{create.isPending ? "Sending…" : "Submit report"}</button></div>
        </form>
      </Section>
      <Section title="Reports">
        {q.isLoading ? <Spinner /> : q.error ? <ErrorNote error={q.error} /> : (
          <DataTable head={["When", "Group", "Category", "Details", "Status"]} empty={q.data?.items.length === 0}>
            {q.data?.items.map((i) => <Tr key={i.id}><Td className="text-muted-foreground">{formatDateTime(i.createdAt)}</Td><Td>{i.groupName ?? "—"}</Td><Td strong>{i.category}</Td><Td>{i.details}</Td><Td><StatusBadge>{i.status}</StatusBadge></Td></Tr>)}
          </DataTable>
        )}
      </Section>
    </div>
  );
}
