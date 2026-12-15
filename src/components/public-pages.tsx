import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Bus, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronRight, Headphones, Hotel, MapPin, Plane, Search, Users, type LucideIcon } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { errorMessage, useMe } from "../lib/api";
import { convertCurrencyMinor, formatDate } from "../lib/format";
import type { PackageCardData, PackageDetailData } from "../lib/types";
import { createBookingFn } from "../server/booking.fn";
import { CurrencyPrices } from "./currency-prices";
import { Eyebrow, PackageCard, PublicFooter, PublicHeader, tierColor } from "./site";
import { Field, inputClass } from "./ui-kit";

export type PackageSearch = { q?: string | undefined; tier?: string | undefined; budget?: string | undefined; duration?: string | undefined };

const selectClass = "h-11 rounded-xl border border-input bg-background px-3 text-sm font-normal text-foreground outline-hidden focus:ring-2 focus:ring-ring";

export function PackagesPage({ packages, search, onFilter }: { packages: PackageCardData[]; search: PackageSearch; onFilter: (field: keyof PackageSearch, value: string) => void }) {
  const [compare, setCompare] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const visible = useMemo(
    () =>
      packages.filter((item) => {
        const text = `${item.name} ${item.tier} ${item.hotelSummary}`.toLowerCase();
        const price = convertCurrencyMinor(item.priceMinor, item.currency, "USD") / 100;
        if (search.q && !text.includes(search.q.toLowerCase())) return false;
        if (search.tier && search.tier !== "All" && item.tier !== search.tier) return false;
        if (search.budget === "under-7000" && price >= 7000) return false;
        if (search.budget === "under-10000" && price >= 10000) return false;
        if (search.duration === "under-21" && item.nights >= 21) return false;
        if (search.duration === "21-plus" && item.nights < 21) return false;
        return true;
      }),
    [packages, search],
  );
  const toggleCompare = (id: string) =>
    setCompare((current) => {
      if (current.includes(id)) return current.filter((value) => value !== id);
      if (current.length >= 3) {
        toast.info("Compare up to three packages at a time.");
        return current;
      }
      return [...current, id];
    });
  const compared = packages.filter((item) => compare.includes(item.id));
  const clear = () => { onFilter("q", ""); onFilter("tier", ""); onFilter("budget", ""); onFilter("duration", ""); };

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader />
      <main>
        <section className="bg-primary py-12 text-primary-foreground sm:py-16">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <Eyebrow light>Find your fit</Eyebrow>
            <h1 className="font-serif text-4xl sm:text-5xl">Hajj packages</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-primary-foreground/70">Compare stays, journey lengths, and levels of support.</p>
          </div>
        </section>
        <section className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
          <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr] lg:p-5">
            <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">Search packages
              <span className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input value={search.q ?? ""} onChange={(event) => onFilter("q", event.target.value)} placeholder="Name, stay, or package type" className="h-11 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm font-normal text-foreground outline-hidden focus:ring-2 focus:ring-ring" /></span>
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">Package type
              <select value={search.tier ?? "All"} onChange={(event) => onFilter("tier", event.target.value === "All" ? "" : event.target.value)} className={selectClass}><option>All</option><option>Economy</option><option>Standard</option><option>Premium</option><option>VIP</option></select>
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">Budget
              <select value={search.budget ?? "all"} onChange={(event) => onFilter("budget", event.target.value === "all" ? "" : event.target.value)} className={selectClass}><option value="all">Any budget</option><option value="under-7000">Under USD 7,000 equivalent</option><option value="under-10000">Under USD 10,000 equivalent</option></select>
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">Duration
              <select value={search.duration ?? "all"} onChange={(event) => onFilter("duration", event.target.value === "all" ? "" : event.target.value)} className={selectClass}><option value="all">Any duration</option><option value="under-21">Under 21 nights</option><option value="21-plus">21 nights or more</option></select>
            </label>
          </div>
          <div className="mt-6 flex items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground"><span className="font-semibold text-foreground">{visible.length}</span> package{visible.length === 1 ? "" : "s"}</p>
            <button type="button" onClick={clear} className="text-xs font-semibold text-primary hover:underline">Clear filters</button>
          </div>
          {visible.length > 0 ? (
            <div className="mt-4 grid gap-5 md:grid-cols-2 xl:grid-cols-3">{visible.map((item) => <PackageCard key={item.id} item={item} onCompare={toggleCompare} compared={compare.includes(item.id)} />)}</div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-border bg-card px-6 py-14 text-center"><Search className="mx-auto size-7 text-muted-foreground" /><h2 className="mt-4 font-semibold text-foreground">No packages match those filters</h2><p className="mt-2 text-sm text-muted-foreground">Try a broader search or clear your filters.</p></div>
          )}
          <p className="mt-7 text-center text-xs leading-5 text-muted-foreground">Prices are per pilgrim. INR, USD, and SAR equivalents are approximate; checkout uses the package base currency. Final dates, inclusions and availability are confirmed when your booking is reviewed.</p>
        </section>
      </main>
      <PublicFooter />
      {compare.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 p-3 shadow-2xl backdrop-blur-md sm:p-4">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-1 sm:px-8">
            <p className="text-sm font-medium text-foreground"><span className="font-semibold text-primary">{compare.length}</span> package{compare.length === 1 ? "" : "s"} selected to compare</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setCompare([]); setCompareOpen(false); }} className="rounded-full px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted">Clear</button>
              <button type="button" onClick={() => setCompareOpen((value) => !value)} className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground">{compareOpen ? "Hide comparison" : "Compare now"}<ArrowRight className="size-3.5" /></button>
            </div>
          </div>
          {compareOpen && (
            <div className="mx-auto mt-3 grid max-w-7xl gap-3 px-1 sm:grid-cols-3 sm:px-8">
              {compared.map((item) => (
                <div key={item.id} className="rounded-xl border border-border bg-background p-3">
                  <p className="text-sm font-semibold text-foreground">{item.name}</p>
                  <CurrencyPrices amountMinor={item.priceMinor} currency={item.currency} className="mt-1 grid gap-1 text-xs text-muted-foreground" />
                  <p className="mt-1 text-xs text-muted-foreground">{item.nights} nights</p>
                  <p className="mt-1 text-xs text-muted-foreground">{item.hotelSummary}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function PackageDetailsPage({ item }: { item: PackageDetailData }) {
  const [room, setRoom] = useState("double");
  const gallery = ["/hajj-ease-madinah.jpg", "/hajj-ease-hotel.jpg"];
  const first = item.departures[0];
  const facts: [LucideIcon, string, string][] = [
    [CalendarDays, `${item.nights} nights`, "Journey length"],
    [Hotel, item.hotelCategory, "Hotel category"],
    [Plane, "Return flights", `From ${first?.departureCity ?? "Delhi"}`],
    [Users, item.seatsLeft > 0 ? `${item.seatsLeft} seats` : "Fully booked", "Current availability"],
  ];
  return (
    <div className="min-h-screen bg-background">
      <PublicHeader />
      <main className="mx-auto max-w-7xl px-5 py-7 sm:px-8 sm:py-10">
        <div className="mb-5 flex items-center gap-2 text-xs text-muted-foreground"><Link to="/packages" className="hover:text-primary">Packages</Link><ChevronRight className="size-3.5" /><span className="text-foreground">{item.name}</span></div>
        <div className="grid gap-3 overflow-hidden rounded-2xl sm:grid-cols-[1.5fr_1fr] sm:grid-rows-2 sm:gap-3">
          <img src={item.imageUrl} alt={`${item.name} journey`} width="1200" height="750" fetchPriority="high" className="aspect-[1.45] size-full object-cover sm:row-span-2 sm:aspect-auto" />
          {gallery.map((src) => <img key={src} src={src} alt="" width="700" height="500" loading="lazy" className="hidden size-full object-cover sm:block" />)}
        </div>
        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tierColor[item.tier]}`}>{item.tier}</span>
            <h1 className="mt-4 font-serif text-4xl leading-tight text-foreground sm:text-5xl">{item.name}</h1>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted-foreground">{item.description}</p>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {facts.map(([Icon, value, label]) => <div key={label} className="rounded-xl border border-border bg-card p-4"><Icon className="size-4 text-primary" /><p className="mt-3 text-sm font-semibold text-foreground">{value}</p><p className="mt-1 text-xs text-muted-foreground">{label}</p></div>)}
            </div>
            <div className="mt-10 grid gap-8 sm:grid-cols-2">
              <div>
                <h2 className="text-lg font-semibold text-foreground">A stay that feels considered</h2>
                <div className="mt-4 grid gap-3 text-sm">
                  <p className="flex gap-3"><MapPin className="mt-0.5 size-4 shrink-0 text-primary" /><span><b className="font-semibold text-foreground">Makkah & Madinah</b><span className="mt-1 block text-muted-foreground">{item.hotelSummary}</span></span></p>
                </div>
              </div>
              <div>
                <h2 className="text-lg font-semibold text-foreground">Included</h2>
                <ul className="mt-4 grid gap-2.5 text-sm text-muted-foreground">{item.inclusions.map((line) => <li key={line} className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />{line}</li>)}</ul>
              </div>
            </div>
            <section className="mt-10">
              <h2 className="text-lg font-semibold text-foreground">Departures</h2>
              {item.departures.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No upcoming departures are open right now.</p> : (
                <div className="mt-4 grid gap-2">
                  {item.departures.map((d) => (
                    <details key={d.id} className="group rounded-xl border border-border bg-card px-4" open={d === first}>
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-4 text-sm font-semibold text-foreground">{d.season} · {formatDate(d.departureDate)} – {formatDate(d.returnDate)}<ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" /></summary>
                      <p className="pb-4 text-sm leading-6 text-muted-foreground">Departing from {d.departureCity}. {d.seatsLeft > 0 ? `${d.seatsLeft} of ${d.capacity} seats available.` : "Fully booked."}</p>
                    </details>
                  ))}
                </div>
              )}
            </section>
            <p className="mt-8 rounded-xl bg-muted p-4 text-xs leading-5 text-muted-foreground">Your booking is reviewed by our team before payment opens. Final dates, hotels and costs are confirmed in your booking confirmation.</p>
          </div>
          <aside className="rounded-2xl border border-border bg-card p-5 shadow-lg shadow-foreground/5 sm:p-6 lg:sticky lg:top-24">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Per pilgrim</p>
            <CurrencyPrices amountMinor={item.priceMinor} currency={item.currency} className="mt-2 grid gap-1 text-lg font-semibold tracking-tight text-foreground" />
            <p className="mt-1 text-xs text-muted-foreground">Approximate equivalents; checkout uses the package base currency ({item.currency}).</p>
            <div className="mt-5 grid gap-3 border-y border-border py-4 text-sm">
              <div className="flex justify-between gap-2"><span className="text-muted-foreground">Next departure</span><span className="font-medium text-foreground">{item.nextDeparture ? formatDate(item.nextDeparture) : "—"}</span></div>
              <div className="flex justify-between gap-2"><span className="text-muted-foreground">Duration</span><span className="font-medium text-foreground">{item.nights} nights</span></div>
              <div className="flex justify-between gap-2"><span className="text-muted-foreground">Room options</span><span className="font-medium text-foreground">Double · triple · quad</span></div>
            </div>
            <label className="mt-4 grid gap-2 text-xs font-semibold text-foreground">Room sharing
              <select value={room} onChange={(event) => setRoom(event.target.value)} className={selectClass}><option value="double">Double sharing</option><option value="triple">Triple sharing</option><option value="quad">Quad sharing</option></select>
            </label>
            <Link to="/book/$packageId" params={{ packageId: item.slug }} className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90">Continue to booking <ArrowRight className="size-4" /></Link>
            <p className="mt-3 text-center text-[11px] leading-5 text-muted-foreground">No payment is taken until your booking is approved.</p>
          </aside>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

type Traveller = { fullName: string; relation: string; gender: string; dateOfBirth: string; nationality: string; passportNumber: string; phone: string };
const blankTraveller = (relation = "Family member"): Traveller => ({ fullName: "", relation, gender: "", dateOfBirth: "", nationality: "", passportNumber: "", phone: "" });
const RELATIONS = ["Spouse", "Parent", "Child", "Sibling", "Family member", "Friend"];

export function BookingPage({ item }: { item: PackageDetailData }) {
  const { data: me, isLoading } = useMe();
  const navigate = useNavigate();
  const available = item.departures.filter((d) => d.seatsLeft > 0);
  const [step, setStep] = useState(1);
  const [departureId, setDepartureId] = useState(available[0]?.id ?? "");
  const [roomSharing, setRoomSharing] = useState("double");
  const [count, setCount] = useState(1);
  const [travellers, setTravellers] = useState<Traveller[]>([{ ...blankTraveller("Self") }]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ reference: string } | null>(null);

  const departure = item.departures.find((d) => d.id === departureId);
  const steps = ["Package", "Traveller details", "Review"];
  const total = item.priceMinor * count;
  const lead = travellers[0] ?? blankTraveller("Self");
  const effective = lead.fullName || me?.fullName || "";

  const setCountSafe = (next: number) => {
    setCount(next);
    setTravellers((current) => Array.from({ length: next }, (_, i) => current[i] ?? blankTraveller()));
  };
  const update = (index: number, patch: Partial<Traveller>) => setTravellers((current) => current.map((t, i) => (i === index ? { ...t, ...patch } : t)));

  const next = (event: FormEvent) => {
    event.preventDefault();
    if (step === 1) {
      if (!departure) return toast.error("Choose a departure date.");
      if (count > departure.seatsLeft) return toast.error(`Only ${departure.seatsLeft} seats left on this departure.`);
      setTravellers((current) => current.map((t, i) => (i === 0 && !t.fullName ? { ...t, fullName: me?.fullName ?? "" } : t)));
    }
    if (step === 2 && travellers.some((t) => t.fullName.trim().length < 2)) return toast.error("Enter the full name of every traveller.");
    if (step < 3) return setStep((s) => s + 1);
    void submit();
  };

  const submit = async () => {
    setBusy(true);
    try {
      const result = await createBookingFn({
        data: {
          departureId, roomSharing: roomSharing as "double", ...(notes ? { notes } : {}),
          members: travellers.map((t, i) => ({
            fullName: t.fullName, relation: i === 0 ? "Self" : t.relation,
            ...(t.gender ? { gender: t.gender as "male" } : {}), ...(t.dateOfBirth ? { dateOfBirth: t.dateOfBirth } : {}),
            ...(t.nationality ? { nationality: t.nationality } : {}), ...(t.passportNumber ? { passportNumber: t.passportNumber } : {}), ...(t.phone ? { phone: t.phone } : {}),
          })),
        },
      });
      setDone({ reference: result.reference });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen bg-background"><PublicHeader />
      <main className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-12">
        <div className="mb-7">
          <Link to="/package/$packageId" params={{ packageId: item.slug }} className="inline-flex items-center gap-2 text-xs font-semibold text-primary"><ChevronRight className="size-4 rotate-180" />Back to package</Link>
          <h1 className="mt-4 font-serif text-4xl text-foreground">Start planning your journey</h1>
          <p className="mt-2 text-sm text-muted-foreground">Share your details, and our team will review your booking before payment opens.</p>
        </div>
        {children}
      </main><PublicFooter /></div>
  );

  if (isLoading) return shell(<p className="py-16 text-center text-sm text-muted-foreground">Loading…</p>);
  if (!me || me.role !== "pilgrim") {
    return shell(
      <div className="rounded-2xl border border-border bg-card p-6 sm:p-10">
        <h2 className="font-serif text-2xl text-foreground">{me ? "Bookings are made from a pilgrim account" : "Sign in to book your journey"}</h2>
        <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">{me ? "You are signed in with an agency account. Use a pilgrim account to create a booking." : "Create a free account (or sign in) so we can keep your booking, family details, documents and payments together."}</p>
        {!me && <div className="mt-6 flex flex-wrap gap-3"><Link to="/register" search={{ next: `/book/${item.slug}` }} className="inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">Create account</Link><Link to="/login" search={{ next: `/book/${item.slug}` }} className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm font-semibold text-foreground">Sign in</Link></div>}
      </div>,
    );
  }
  if (available.length === 0) return shell(<div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">This package has no departures with seats available right now. Please check other packages.</div>);

  if (done) {
    return shell(
      <div className="rounded-2xl border border-border bg-card p-6 sm:p-10">
        <span className="grid size-12 place-items-center rounded-full bg-success/10 text-success"><Check className="size-6" /></span>
        <h2 className="mt-5 font-serif text-3xl text-foreground">Booking received</h2>
        <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">Your reference is <b className="text-foreground">{done.reference}</b>. Our team will review your details and notify you when payment opens. Meanwhile, upload your documents from your pilgrim space.</p>
        <div className="mt-6 rounded-xl bg-muted p-4 text-sm">
          <p><span className="font-semibold text-foreground">{item.name}</span><span className="mx-2 text-muted-foreground">·</span><span className="text-muted-foreground">{effective}</span></p>
          <CurrencyPrices amountMinor={total} currency={item.currency} className="mt-2 grid gap-1 font-semibold text-primary" />
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/pilgrim/$section" params={{ section: "documents" }} className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">Upload documents <ArrowRight className="size-4" /></Link>
          <button type="button" onClick={() => void navigate({ to: "/pilgrim/$section", params: { section: "bookings" } })} className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm font-semibold text-foreground">View my bookings</button>
        </div>
      </div>,
    );
  }

  return shell(
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <form onSubmit={next} className="rounded-2xl border border-border bg-card p-5 sm:p-8">
        <div className="mb-8 grid grid-cols-3 gap-3">{steps.map((label, index) => <div key={label} className="grid gap-2"><span className={`h-1 rounded-full ${index + 1 <= step ? "bg-primary" : "bg-muted"}`} /><span className={`text-xs font-medium ${index + 1 === step ? "text-primary" : "text-muted-foreground"}`}>{index + 1}. {label}</span></div>)}</div>
        {step === 1 && (
          <div>
            <h2 className="text-xl font-semibold text-foreground">Your package</h2>
            <div className="mt-5 rounded-xl border border-border bg-background p-4"><div className="flex gap-4"><img src={item.imageUrl} alt="" width="240" height="140" className="hidden h-24 w-36 rounded-lg object-cover sm:block" /><div><span className="text-xs font-semibold text-primary">{item.tier}</span><h3 className="mt-1 font-semibold text-foreground">{item.name}</h3><p className="mt-1 text-xs text-muted-foreground">{item.nights} nights · {item.hotelSummary}</p><CurrencyPrices amountMinor={item.priceMinor} currency={item.currency} className="mt-2 grid gap-1 text-sm font-semibold text-foreground" /><p className="mt-1 text-xs text-muted-foreground">per pilgrim</p></div></div></div>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <Field label="Departure"><select value={departureId} onChange={(e) => setDepartureId(e.target.value)} className={selectClass}>{item.departures.map((d) => <option key={d.id} value={d.id} disabled={d.seatsLeft === 0}>{d.season} · {formatDate(d.departureDate)}{d.seatsLeft === 0 ? " (full)" : ` · ${d.seatsLeft} left`}</option>)}</select></Field>
              <Field label="Number of pilgrims"><select value={count} onChange={(e) => setCountSafe(Number(e.target.value))} className={selectClass}>{Array.from({ length: Math.min(6, departure?.seatsLeft ?? 6) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} {n === 1 ? "pilgrim" : "pilgrims"}</option>)}</select></Field>
              <Field label="Room sharing"><select value={roomSharing} onChange={(e) => setRoomSharing(e.target.value)} className={selectClass}><option value="double">Double</option><option value="triple">Triple</option><option value="quad">Quad</option></select></Field>
            </div>
          </div>
        )}
        {step === 2 && (
          <div>
            <h2 className="text-xl font-semibold text-foreground">Traveller details</h2>
            <p className="mt-2 text-sm text-muted-foreground">Enter details exactly as they appear on each passport. You can upload documents after booking.</p>
            <div className="mt-5 grid gap-6">
              {travellers.map((t, i) => (
                <fieldset key={i} className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
                  <legend className="px-2 text-xs font-semibold text-primary">{i === 0 ? "Lead pilgrim (you)" : `Traveller ${i + 1}`}</legend>
                  <Field label="Full name" className="sm:col-span-2"><input required value={t.fullName} onChange={(e) => update(i, { fullName: e.target.value })} autoComplete={i === 0 ? "name" : "off"} placeholder="As on passport" className={inputClass} /></Field>
                  {i > 0 && <Field label="Relationship"><select value={t.relation} onChange={(e) => update(i, { relation: e.target.value })} className={selectClass}>{RELATIONS.map((r) => <option key={r}>{r}</option>)}</select></Field>}
                  <Field label="Gender"><select value={t.gender} onChange={(e) => update(i, { gender: e.target.value })} className={selectClass}><option value="">Select</option><option value="male">Male</option><option value="female">Female</option></select></Field>
                  <Field label="Date of birth"><input type="date" value={t.dateOfBirth} onChange={(e) => update(i, { dateOfBirth: e.target.value })} max={new Date().toISOString().slice(0, 10)} className={inputClass} /></Field>
                  <Field label="Nationality"><input value={t.nationality} onChange={(e) => update(i, { nationality: e.target.value })} className={inputClass} /></Field>
                  <Field label="Passport number"><input value={t.passportNumber} onChange={(e) => update(i, { passportNumber: e.target.value })} autoComplete="off" className={inputClass} /></Field>
                  <Field label="Phone"><input value={t.phone} onChange={(e) => update(i, { phone: e.target.value })} inputMode="tel" className={inputClass} /></Field>
                </fieldset>
              ))}
              <Field label="Anything we should know? (optional)"><textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={3} className="rounded-xl border border-input bg-background p-3 text-sm font-normal outline-hidden focus:ring-2 focus:ring-ring" /></Field>
            </div>
          </div>
        )}
        {step === 3 && (
          <div>
            <h2 className="text-xl font-semibold text-foreground">Review your booking</h2>
            <div className="mt-5 grid gap-3 rounded-xl bg-muted p-4 text-sm">
              <div className="flex justify-between gap-3"><span className="text-muted-foreground">Package</span><span className="font-medium text-foreground">{item.name}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted-foreground">Departure</span><span className="font-medium text-foreground">{departure ? `${departure.season} · ${formatDate(departure.departureDate)}` : "—"}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted-foreground">Travellers</span><span className="text-right font-medium text-foreground">{travellers.map((t) => t.fullName).join(", ")}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted-foreground">Room sharing</span><span className="font-medium capitalize text-foreground">{roomSharing}</span></div>
              <div className="flex flex-col justify-between gap-3 border-t border-border pt-3 sm:flex-row"><span className="font-semibold text-foreground">Total</span><CurrencyPrices amountMinor={total} currency={item.currency} className="grid gap-1 text-sm font-semibold text-primary sm:text-right" /></div>
            </div>
            <p className="mt-4 rounded-xl border border-accent/40 bg-accent/10 p-4 text-xs leading-5 text-foreground">Submitting creates your booking for review. You will not be charged now — payment opens after approval, starting with a 30% advance.</p>
          </div>
        )}
        <div className="mt-8 flex flex-col-reverse justify-between gap-3 sm:flex-row">
          {step > 1 ? <button type="button" onClick={() => setStep((s) => s - 1)} className="h-11 rounded-full border border-border px-5 text-sm font-semibold text-foreground">Back</button> : <span />}
          <button type="submit" disabled={busy} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60">{step < 3 ? "Continue" : busy ? "Submitting…" : "Submit booking"}{step < 3 ? <ArrowRight className="size-4" /> : <Check className="size-4" />}</button>
        </div>
      </form>
      <aside className="h-fit rounded-2xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold text-foreground">Your journey at a glance</h2>
        <div className="mt-4 grid gap-4 text-sm">
          <p className="flex items-center gap-3 text-muted-foreground"><Hotel className="size-4 text-primary" />Makkah and Madinah stays</p>
          <p className="flex items-center gap-3 text-muted-foreground"><Bus className="size-4 text-primary" />Intercity group transport</p>
          <p className="flex items-center gap-3 text-muted-foreground"><Headphones className="size-4 text-primary" />Guidance through your trip</p>
        </div>
        <div className="mt-5 flex flex-col justify-between gap-2 border-t border-border pt-4 text-sm sm:flex-row"><span className="text-muted-foreground">Total ({count})</span><CurrencyPrices amountMinor={total} currency={item.currency} className="grid gap-1 font-semibold text-primary sm:text-right" /></div>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">Approximate equivalents shown. Checkout uses {item.currency}. Final dates, inclusions and costs are confirmed by your travel agency.</p>
      </aside>
    </div>,
  );
}

