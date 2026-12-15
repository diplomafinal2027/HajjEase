import { Link } from "@tanstack/react-router";
import { ArrowRight, CircleHelp, Globe2, HeartHandshake, MapPin, MessageCircle, Phone, ShieldCheck, type LucideIcon } from "lucide-react";
import { Mail } from "lucide-react";

import { Eyebrow, PublicFooter, PublicHeader } from "./site";

export type AgencyInfo = { name: string; email: string; phone: string; address: string };

const values: [LucideIcon, string, string][] = [
  [ShieldCheck, "Clarity at each step", "Know what needs attention and what comes next."],
  [HeartHandshake, "Support for the whole family", "Keep essential details close across the journey."],
  [Globe2, "Designed for every screen", "A considered experience on desktop, tablet, and mobile."],
];

export function InfoPage({ page, agency }: { page: "about" | "contact"; agency?: AgencyInfo | undefined }) {
  const isAbout = page === "about";
  const hasContact = Boolean(agency && (agency.email || agency.phone || agency.address));
  return (
    <div className="min-h-screen bg-background">
      <PublicHeader />
      <main>
        <section className="bg-primary py-14 text-primary-foreground sm:py-20">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <Eyebrow light>{isAbout ? "Our approach" : "Here when you need us"}</Eyebrow>
            <h1 className="max-w-3xl font-serif text-4xl leading-tight sm:text-6xl">{isAbout ? "A little more ease for a journey that means everything." : "Let’s make your next step a little clearer."}</h1>
            <p className="mt-5 max-w-2xl text-sm leading-7 text-primary-foreground/75 sm:text-base">
              {isAbout ? "HajjEase is designed around the people, preparation, and moments that make the pilgrimage so meaningful." : "Questions about a package, your documents or a payment? Reach our team — or sign in to message us from your pilgrim space."}
            </p>
          </div>
        </section>
        <section className="mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1.1fr_.9fr] lg:items-center">
          <img src={isAbout ? "/hajj-ease-madinah.jpg" : "/hajj-ease-hotel.jpg"} alt={isAbout ? "Madinah courtyard at dusk" : "HajjEase accommodation"} width="1200" height="750" fetchPriority="high" className="aspect-[1.3] w-full rounded-2xl object-cover" />
          <div>
            <Eyebrow>{isAbout ? "Built around pilgrims" : "Contact options"}</Eyebrow>
            <h2 className="font-serif text-3xl text-foreground sm:text-4xl">{isAbout ? "Confidence in the details. Space for the sacred." : "Start with a clear next step."}</h2>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              {isAbout
                ? "From keeping family information together to making the itinerary easy to find, HajjEase brings practical parts of travel into one calm experience. The design is made to help pilgrims and the people supporting them feel prepared."
                : "Choose the way that suits you best. Signed-in pilgrims can open a support request and track our reply in their portal."}
            </p>
            {isAbout ? (
              <div className="mt-7 grid gap-4">
                {values.map(([Icon, title, copy]) => (
                  <div key={title} className="flex gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/8 text-primary"><Icon className="size-5" /></span>
                    <div><p className="text-sm font-semibold text-foreground">{title}</p><p className="mt-1 text-sm text-muted-foreground">{copy}</p></div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-7 grid gap-3 sm:grid-cols-2">
                {hasContact && agency && (
                  <div className="rounded-xl border border-border bg-card p-4 sm:col-span-2">
                    <p className="text-sm font-semibold text-foreground">{agency.name}</p>
                    <div className="mt-3 grid gap-2 text-sm text-muted-foreground">
                      {agency.phone && <a href={`tel:${agency.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-2 hover:text-primary"><Phone className="size-4 text-primary" />{agency.phone}</a>}
                      {agency.email && <a href={`mailto:${agency.email}`} className="inline-flex items-center gap-2 hover:text-primary"><Mail className="size-4 text-primary" />{agency.email}</a>}
                      {agency.address && <span className="inline-flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-primary" />{agency.address}</span>}
                    </div>
                  </div>
                )}
                <div className="rounded-xl border border-border bg-card p-4">
                  <MessageCircle className="size-5 text-primary" />
                  <p className="mt-3 text-sm font-semibold text-foreground">Message our team</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">Open a support request from your pilgrim space.</p>
                  <Link to="/pilgrim/$section" params={{ section: "support" }} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">Open support <ArrowRight className="size-3.5" /></Link>
                </div>
                <div className="rounded-xl border border-border bg-card p-4">
                  <CircleHelp className="size-5 text-primary" />
                  <p className="mt-3 text-sm font-semibold text-foreground">Package questions</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">Review dates, inclusions and pricing.</p>
                  <Link to="/packages" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">Browse packages <ArrowRight className="size-3.5" /></Link>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
