import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Hotel,
  Menu,
  Plane,
  Plus,
  Users,
  X,
} from "lucide-react";

import { useAction, useMe } from "../lib/api";
import type { PackageCardData } from "../lib/types";
import { logoutFn } from "../server/auth.fn";
import type { Role } from "../server/session.server";
import { CurrencyPrices } from "./currency-prices";

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link to="/" className="inline-flex shrink-0 items-center gap-2.5" aria-label="HajjEase home">
      <span className="grid size-10 place-items-center rounded-xl bg-primary shadow-sm">
        <svg viewBox="0 0 32 32" aria-hidden="true" className="size-6">
          <path
            fill="var(--accent)"
            d="M19.2 4.1a11.9 11.9 0 1 0 9 18.6A10.7 10.7 0 1 1 19.2 4.1Z"
          />
          <circle cx="23.8" cy="7.6" r="1.15" fill="var(--accent)" />
        </svg>
      </span>
      <span className={`text-lg font-semibold tracking-tight ${inverse ? "text-primary-foreground" : "text-foreground"}`}>
        Hajj<span className={inverse ? "text-accent" : "text-primary"}>Ease</span>
      </span>
    </Link>
  );
}

export const tierColor: Record<string, string> = {
  Economy: "bg-secondary/10 text-secondary",
  Standard: "bg-accent/25 text-foreground",
  Premium: "bg-primary/10 text-primary",
  VIP: "bg-primary text-primary-foreground",
};

export const portalPath = (role: Role) => (role === "admin" ? "/admin/dashboard" : role === "staff" ? "/staff/dashboard" : "/pilgrim/overview");

/** Link to the signed-in user's own portal. */
export function PortalLink({ role, className, children }: { role: Role; className?: string; children: React.ReactNode }) {
  if (role === "admin") return <Link to="/admin/$section" params={{ section: "dashboard" }} className={className}>{children}</Link>;
  if (role === "staff") return <Link to="/staff/$section" params={{ section: "dashboard" }} className={className}>{children}</Link>;
  return <Link to="/pilgrim/$section" params={{ section: "overview" }} className={className}>{children}</Link>;
}

export function useSignOut() {
  const router = useRouter();
  const client = useQueryClient();
  return useAction(() => logoutFn(), {
    onSuccess: async () => {
      client.clear();
      await router.invalidate();
      await router.navigate({ to: "/" });
    },
  });
}

const navLinks = [
  ["Home", "/"],
  ["Hajj packages", "/packages"],
  ["Our approach", "/about"],
  ["Contact", "/contact"],
] as const;

function PublicHeader() {
  const [open, setOpen] = useState(false);
  const { data: me } = useMe();
  const signOut = useSignOut();
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-card/95 backdrop-blur-md">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <Brand />
        <nav className="hidden items-center gap-8 lg:flex" aria-label="Main navigation">
          {navLinks.map(([label, href]) => <Link key={href} to={href} className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary">{label}</Link>)}
        </nav>
        <div className="hidden items-center gap-3 lg:flex">
          {me ? (
            <>
              <button type="button" onClick={() => signOut.mutate(undefined)} className="px-3 py-2 text-sm font-semibold text-foreground transition-colors hover:text-primary">Sign out</button>
              <PortalLink role={me.role} className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">My space</PortalLink>
            </>
          ) : (
            <>
              <Link to="/login" className="px-3 py-2 text-sm font-semibold text-foreground transition-colors hover:text-primary">Log in</Link>
              <Link to="/register" className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">Create account</Link>
            </>
          )}
        </div>
        <button type="button" onClick={() => setOpen((value) => !value)} className="grid size-10 place-items-center rounded-full border border-border text-foreground lg:hidden" aria-label={open ? "Close navigation" : "Open navigation"} aria-expanded={open}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {open && (
        <nav className="border-t border-border bg-card px-5 py-4 lg:hidden" aria-label="Mobile navigation">
          <div className="mx-auto grid max-w-7xl gap-1">
            {navLinks.map(([label, href]) => <Link key={href} to={href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-3 text-sm font-medium text-foreground hover:bg-muted">{label}</Link>)}
            {me ? (
              <>
                <PortalLink role={me.role} className="rounded-lg px-3 py-3 text-sm font-medium text-foreground hover:bg-muted">My space</PortalLink>
                <button type="button" onClick={() => signOut.mutate(undefined)} className="rounded-lg px-3 py-3 text-left text-sm font-medium text-foreground hover:bg-muted">Sign out</button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setOpen(false)} className="rounded-lg px-3 py-3 text-sm font-medium text-foreground hover:bg-muted">Log in</Link>
                <Link to="/register" onClick={() => setOpen(false)} className="rounded-lg px-3 py-3 text-sm font-medium text-foreground hover:bg-muted">Create account</Link>
              </>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
export { PublicHeader };

export function PublicFooter() {
  const { data: me } = useMe();
  return (
    <footer className="bg-primary text-primary-foreground">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Brand inverse />
          <p className="mt-4 max-w-xs text-sm leading-6 text-primary-foreground/70">A more thoughtful way to prepare for the journey of a lifetime.</p>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Explore</h3>
          <div className="mt-4 grid gap-3 text-sm text-primary-foreground/70">
            <Link to="/packages" className="hover:text-primary-foreground">Hajj packages</Link>
            <Link to="/about" className="hover:text-primary-foreground">Our approach</Link>
            <Link to="/contact" className="hover:text-primary-foreground">Contact</Link>
          </div>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Your account</h3>
          <div className="mt-4 grid gap-3 text-sm text-primary-foreground/70">
            {me ? (
              <PortalLink role={me.role} className="hover:text-primary-foreground">Open my space</PortalLink>
            ) : (
              <>
                <Link to="/login" className="hover:text-primary-foreground">Sign in</Link>
                <Link to="/register" className="hover:text-primary-foreground">Create an account</Link>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="border-t border-primary-foreground/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-5 text-xs text-primary-foreground/55 sm:px-8 md:flex-row md:items-center md:justify-between">
          <span>© {new Date().getFullYear()} HajjEase</span>
          <span>Made for a journey that matters.</span>
        </div>
      </div>
    </footer>
  );
}

export function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return (
    <p className={`mb-3 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] ${light ? "text-accent" : "text-primary"}`}>
      <span className="h-px w-6 bg-current" /> {children}
    </p>
  );
}

export function SectionHeading({ eyebrow, title, copy, light = false }: { eyebrow: string; title: string; copy?: string; light?: boolean }) {
  return (
    <div className="max-w-2xl">
      <Eyebrow light={light}>{eyebrow}</Eyebrow>
      <h2 className={`font-serif text-3xl leading-tight tracking-tight sm:text-4xl ${light ? "text-primary-foreground" : "text-foreground"}`}>{title}</h2>
      {copy && <p className={`mt-4 max-w-xl text-sm leading-7 sm:text-base ${light ? "text-primary-foreground/70" : "text-muted-foreground"}`}>{copy}</p>}
    </div>
  );
}

export function PackageCard({ item, onCompare, compared = false }: { item: PackageCardData; onCompare?: (id: string) => void; compared?: boolean }) {
  return (
    <article className="group overflow-hidden rounded-2xl border border-border bg-card transition-all duration-200 hover:-translate-y-1 hover:shadow-lg">
      <div className="relative aspect-[1.72] overflow-hidden bg-muted">
        <img src={item.imageUrl} alt={`${item.name} pilgrimage setting`} width="900" height="525" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
        <span className={`absolute left-4 top-4 rounded-full px-3 py-1 text-[11px] font-semibold ${tierColor[item.tier]}`}>{item.tier}</span>
        {onCompare && (
          <button type="button" onClick={() => onCompare(item.id)} className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-card/70 bg-card/95 px-3 py-1.5 text-xs font-semibold text-foreground shadow-sm">
            {compared ? <Check className="size-3.5 text-primary" /> : <Plus className="size-3.5" />}
            {compared ? "Added" : "Compare"}
          </button>
        )}
      </div>
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">{item.tagline}</p>
            <h3 className="mt-1 text-lg font-semibold tracking-tight text-foreground">{item.name}</h3>
          </div>
          <div className="shrink-0 text-right">
            <CurrencyPrices amountMinor={item.priceMinor} currency={item.currency} className="grid gap-1 text-xs font-semibold text-primary" />
            <p className="text-[11px] text-muted-foreground">per pilgrim</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 border-y border-border py-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-2"><CalendarDays className="size-4 text-primary" />{item.nights} nights</span>
          <span className="inline-flex items-center gap-2"><Hotel className="size-4 text-primary" />{item.hotelCategory} stays</span>
          <span className="inline-flex items-center gap-2"><Plane className="size-4 text-primary" />Return flights</span>
          <span className="inline-flex items-center gap-2"><Users className="size-4 text-primary" />{item.seatsLeft > 0 ? `${item.seatsLeft} seats left` : "Fully booked"}</span>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <Link to="/package/$packageId" params={{ packageId: item.slug }} className="text-sm font-semibold text-primary hover:underline">View details</Link>
          <Link to="/book/$packageId" params={{ packageId: item.slug }} className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">Choose package <ArrowRight className="size-4" /></Link>
        </div>
      </div>
    </article>
  );
}
