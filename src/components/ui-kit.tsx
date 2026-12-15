import { Loader2, X, type LucideIcon } from "lucide-react";
import { useEffect, type ReactNode } from "react";

import { BOOKING_STATUS_LABEL } from "../lib/booking-rules";

const GOOD = ["Approved", "Paid", "Confirmed", "Present", "Verified", "Complete", "Active", "Succeeded", "Processed", "Resolved", "Open for booking"];
const WARN = ["Needs review", "Pending", "Upcoming", "Due soon", "In progress", "Awaiting", "Requested", "Open", "Created"];
const BAD = ["Rejected", "Overdue", "Absent", "Cancelled", "Failed", "Disabled"];

export const statusLabel = (status: string) =>
  BOOKING_STATUS_LABEL[status] ?? status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export function StatusBadge({ children }: { children: string }) {
  const label = statusLabel(children);
  const style = GOOD.includes(label) ? "bg-success/10 text-success" : WARN.includes(label) ? "bg-warning/10 text-warning" : BAD.includes(label) ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground";
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${style}`}>{label}</span>;
}

export function MetricCard({ label, value, change, icon: Icon }: { label: string; value: string; change?: string; icon: LucideIcon }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/8 text-primary"><Icon className="size-[18px]" /></span>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-foreground">{value}</p>
      {change && <p className="mt-2 text-[11px] text-muted-foreground">{change}</p>}
    </div>
  );
}

export function ProgressLine({ value, label, note }: { value: number; label: string; note: string }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-xs"><span className="font-medium text-foreground">{label}</span><span className="text-muted-foreground">{note}</span></div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(Math.max(value, 0), 100)}%` }} /></div>
    </div>
  );
}

export const inputClass = "h-11 w-full rounded-xl border border-input bg-background px-3 text-sm font-normal text-foreground outline-hidden focus:ring-2 focus:ring-ring disabled:opacity-60";
export const smallInputClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm font-normal text-foreground outline-hidden focus:ring-2 focus:ring-ring";
export const primaryButton = "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60";
export const outlineButton = "inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border px-4 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-60";
export const chipButton = "rounded-full px-2.5 py-1.5 text-[10px] font-semibold disabled:opacity-50";

export function Field({ label, children, help, className = "" }: { label: string; children: ReactNode; help?: string | undefined; className?: string }) {
  return (
    <label className={`grid gap-2 text-xs font-semibold text-foreground ${className}`}>
      {label}
      {children}
      {help && <span className="text-[11px] font-normal text-muted-foreground">{help}</span>}
    </label>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{label}</div>;
}

export function EmptyState({ title, copy, icon: Icon }: { title: string; copy?: string; icon?: LucideIcon }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
      {Icon && <Icon className="mx-auto size-7 text-muted-foreground" />}
      <h2 className="mt-3 text-sm font-semibold text-foreground">{title}</h2>
      {copy && <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-muted-foreground">{copy}</p>}
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : "Could not load this page.";
  return <div role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 p-5 text-sm text-destructive">{message}</div>;
}

export function Section({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div><h2 className="text-sm font-semibold text-foreground">{title}</h2>{subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}</div>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function PageHeading({ eyebrow, title, copy, action }: { eyebrow: string; title: string; copy?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{eyebrow}</p>
        <h1 className="mt-2 font-serif text-3xl text-foreground sm:text-4xl">{title}</h1>
        {copy && <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{copy}</p>}
      </div>
      {action}
    </div>
  );
}

export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-foreground/40 p-4">
      <div className={`w-full ${wide ? "max-w-2xl" : "max-w-md"} rounded-2xl border border-border bg-card p-5 shadow-xl`}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="grid size-8 place-items-center rounded-full hover:bg-muted"><X className="size-4" /></button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

/** Simple responsive table. */
export function DataTable({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] text-left text-xs">
        <thead><tr className="border-b border-border text-muted-foreground">{head.map((h, i) => <th key={h + i} className={`pb-3 pr-4 font-medium ${i === head.length - 1 && h === "Actions" ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
      {empty && <p className="py-10 text-center text-sm text-muted-foreground">Nothing here yet.</p>}
    </div>
  );
}
export const Td = ({ children, strong = false, className = "" }: { children: ReactNode; strong?: boolean; className?: string }) => (
  <td className={`py-3 pr-4 ${strong ? "font-semibold text-primary" : "text-foreground"} ${className}`}>{children}</td>
);
export const Tr = ({ children }: { children: ReactNode }) => <tr className="border-b border-border/70 last:border-0">{children}</tr>;
