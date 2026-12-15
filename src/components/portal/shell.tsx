import { Link } from "@tanstack/react-router";
import { Bell, LayoutDashboard, LogOut, Menu, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import { useData } from "../../lib/api";
import { initials } from "../../lib/format";
import { unreadCountFn } from "../../server/pilgrim.fn";
import { Brand, useSignOut } from "../site";
import { portalMenus, type NavItem, type PortalRole } from "./menus";

export type PortalUser = { id: string; fullName: string; email: string; role: PortalRole };

const toPath = (role: PortalRole) => (role === "admin" ? "/admin/$section" : role === "staff" ? "/staff/$section" : "/pilgrim/$section") as "/admin/$section" | "/staff/$section" | "/pilgrim/$section";

function PortalLink({ role, item, active, mobile = false }: { role: PortalRole; item: NavItem; active: boolean; mobile?: boolean }) {
  const Icon = item.icon;
  return (
    <Link to={toPath(role)} params={{ section: item.slug }} aria-current={active ? "page" : false} aria-label={item.label}
      className={`group flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm transition-colors ${mobile ? "justify-center px-2" : ""} ${active ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
      <Icon className="size-[18px] shrink-0" /><span className={mobile ? "sr-only" : "truncate"}>{item.label}</span>
    </Link>
  );
}

const roleTitle = { admin: "Agency workspace", staff: "Travel staff", pilgrim: "Pilgrim space" } as const;
const roleSubtitle = { admin: "Agency administrator", staff: "Travel staff", pilgrim: "Pilgrim" } as const;

function Sidebar({ role, section, user, mobile = false, onClose, badges }: { role: PortalRole; section: string; user: PortalUser; mobile?: boolean; onClose?: () => void; badges?: Record<string, number> }) {
  const items = portalMenus[role];
  const selected = items.find((item) => item.slug === section)?.slug ?? items[0]?.slug;
  const signOut = useSignOut();
  const dark = role === "admin";
  return (
    <aside className={`flex h-full flex-col ${dark ? "bg-primary text-primary-foreground" : "bg-card text-foreground"} ${mobile ? "w-[min(88vw,300px)] border-r border-border p-4 shadow-2xl" : "w-full p-4"}`}>
      <div className="flex items-center justify-between px-1 py-2">
        <div><Brand inverse={dark} /><p className={`mt-2 pl-1 text-[10px] font-semibold uppercase tracking-[0.15em] ${dark ? "text-primary-foreground/55" : "text-muted-foreground"}`}>{roleTitle[role]}</p></div>
        {mobile && <button type="button" onClick={onClose} aria-label="Close menu" className={`grid size-9 place-items-center rounded-full ${dark ? "text-primary-foreground hover:bg-primary-foreground/10" : "text-foreground hover:bg-muted"}`}><X className="size-4" /></button>}
      </div>
      <div className={`my-4 h-px ${dark ? "bg-primary-foreground/10" : "bg-border"}`} />
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto" aria-label={`${role} navigation`}>
        {items.map((item) => {
          const Icon = item.icon;
          const active = selected === item.slug;
          const badge = badges?.[item.slug];
          return (
            <Link key={item.slug} to={toPath(role)} params={{ section: item.slug }} onClick={onClose} aria-current={active ? "page" : false}
              className={`flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm transition-colors ${active ? (dark ? "bg-primary-foreground/15 font-semibold text-primary-foreground" : "bg-primary/10 font-semibold text-primary") : dark ? "text-primary-foreground/70 hover:bg-primary-foreground/10 hover:text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
              <Icon className="size-[17px] shrink-0" /><span className="truncate">{item.label}</span>
              {badge ? <span className="ml-auto grid min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[10px] font-bold text-foreground">{badge}</span> : null}
            </Link>
          );
        })}
      </nav>
      <div className={`mt-4 rounded-xl p-3 ${dark ? "bg-primary-foreground/8" : "bg-muted"}`}>
        <div className="flex items-center gap-3">
          <span className={`grid size-9 place-items-center rounded-full ${dark ? "bg-accent/20 text-accent" : "bg-primary/10 text-primary"}`}><span className="text-xs font-bold">{initials(user.fullName)}</span></span>
          <div className="min-w-0"><p className={`truncate text-xs font-semibold ${dark ? "text-primary-foreground" : "text-foreground"}`}>{user.fullName}</p><p className={`mt-0.5 truncate text-[10px] ${dark ? "text-primary-foreground/55" : "text-muted-foreground"}`}>{roleSubtitle[role]}</p></div>
        </div>
      </div>
      <Link to="/" className={`mt-3 flex h-10 items-center gap-3 rounded-xl px-3 text-sm ${dark ? "text-primary-foreground/70 hover:bg-primary-foreground/10" : "text-muted-foreground hover:bg-muted"}`}><LayoutDashboard className="size-[17px]" />Public site</Link>
      <button type="button" onClick={() => signOut.mutate(undefined)} className={`flex h-10 items-center gap-3 rounded-xl px-3 text-left text-sm ${dark ? "text-primary-foreground/70 hover:bg-primary-foreground/10" : "text-muted-foreground hover:bg-muted"}`}><LogOut className="size-[17px]" />Sign out</button>
    </aside>
  );
}

export function PortalShell({ role, section, user, children, badges }: { role: PortalRole; section: string; user: PortalUser; children: ReactNode; badges?: Record<string, number> }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const menu = portalMenus[role];
  const item = menu.find((entry) => entry.slug === section) ?? menu[0]!;
  const mobileSlugs = role === "admin" ? ["dashboard", "bookings", "pilgrims", "documents"] : role === "staff" ? ["dashboard", "groups", "pilgrims", "attendance"] : ["overview", "bookings", "documents", "payments"];
  const mobileItems = mobileSlugs.map((slug) => menu.find((entry) => entry.slug === slug)).filter((entry): entry is NavItem => entry !== undefined);
  const heading = role === "admin" ? "HajjEase Admin" : role === "staff" ? "HajjEase Staff" : "Pilgrim portal";
  const unread = useData(["unread"], () => unreadCountFn());
  const notifSlug = role === "staff" ? "announcements" : "notifications";
  return (
    <div className={`min-h-screen ${role === "admin" ? "bg-[#f3f6f3]" : "bg-background"}`}>
      <div className="flex min-h-screen">
        <div className="hidden w-[260px] shrink-0 lg:block"><div className="sticky top-0 h-screen"><Sidebar role={role} section={section} user={user} {...(badges ? { badges } : {})} /></div></div>
        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-border/80 bg-card/90 px-4 backdrop-blur-md sm:px-7">
            <div className="flex min-w-0 items-center gap-3">
              <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open portal navigation" className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-foreground lg:hidden"><Menu className="size-4" /></button>
              <div className="hidden sm:block lg:hidden"><Brand /></div>
              <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{heading}</p><p className="truncate text-sm font-semibold text-foreground">{item.label}</p></div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <Link to={toPath(role)} params={{ section: notifSlug }} aria-label={`Notifications${unread.data ? `, ${unread.data} unread` : ""}`} className="relative grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
                <Bell className="size-[18px]" />{unread.data ? <span className="absolute right-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[9px] font-bold text-foreground">{unread.data > 9 ? "9+" : unread.data}</span> : null}
              </Link>
              <span className="hidden h-7 w-px bg-border sm:block" />
              <div className="flex items-center gap-2 rounded-full p-1 pr-2"><span className="grid size-8 place-items-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">{initials(user.fullName)}</span><span className="hidden text-xs font-semibold text-foreground sm:block">{user.fullName}</span></div>
            </div>
          </header>
          <main className="mx-auto max-w-[1500px] px-4 py-6 pb-24 sm:px-7 sm:py-8 lg:px-9 lg:pb-10">{children}</main>
        </div>
      </div>
      {mobileOpen && <div className="fixed inset-0 z-50 flex lg:hidden"><button type="button" className="absolute inset-0 bg-foreground/45" onClick={() => setMobileOpen(false)} aria-label="Close navigation overlay" /><div className="relative h-full"><Sidebar role={role} section={section} user={user} mobile onClose={() => setMobileOpen(false)} {...(badges ? { badges } : {})} /></div></div>}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-border bg-card/95 px-2 pb-[max(env(safe-area-inset-bottom),0.4rem)] pt-2 backdrop-blur-md lg:hidden" aria-label="Quick portal navigation">
        {mobileItems.map((navItem) => <PortalLink key={navItem.slug} role={role} item={navItem} active={item.slug === navItem.slug} mobile />)}
      </nav>
    </div>
  );
}
