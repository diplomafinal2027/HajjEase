import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  ChevronDown,
  HandHeart,
  HeartHandshake,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  WalletCards,
  type LucideIcon,
} from "lucide-react";

import type { PackageCardData } from "../lib/types";
import { Eyebrow, PackageCard, PublicFooter, PublicHeader, SectionHeading } from "./site";

export function HomePage({ packages }: { packages: PackageCardData[] }) {
  return (
    <div className="min-h-screen bg-background">
      <PublicHeader />
      <main>
        <section className="relative isolate flex min-h-[590px] items-center overflow-hidden sm:min-h-[650px]">
          <img src="/hajj-ease-kaaba.jpg" alt="The Kaaba at Masjid al-Haram at golden hour" width="1792" height="1008" fetchPriority="high" className="absolute inset-0 -z-20 size-full object-cover object-[57%_center]" />
          <div className="absolute inset-0 -z-10 bg-linear-to-r from-primary/95 via-primary/75 to-primary/20" />
          <div className="absolute inset-0 -z-10 bg-linear-to-t from-primary/55 via-transparent to-primary/10" />
          <div className="mx-auto w-full max-w-7xl px-5 pb-24 pt-20 sm:px-8 sm:pb-28 sm:pt-24 lg:pb-32">
            <div className="max-w-2xl">
              <Eyebrow light>Hajj, held with care</Eyebrow>
              <h1 className="max-w-xl font-serif text-5xl leading-[1.06] tracking-tight text-primary-foreground sm:text-6xl lg:text-7xl">Your Sacred Journey Begins Here</h1>
              <p className="mt-6 max-w-lg text-base leading-7 text-primary-foreground/80 sm:text-lg sm:leading-8">A comfortable, well-organized Hajj experience — thoughtfully planned so you can focus on what matters most.</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link to="/packages" className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-accent px-6 text-sm font-semibold text-foreground transition-transform hover:-translate-y-0.5">Explore packages <ArrowRight className="size-4" /></Link>
                <Link to="/packages" className="inline-flex h-12 items-center justify-center rounded-full border border-primary-foreground/35 bg-primary-foreground/10 px-6 text-sm font-semibold text-primary-foreground backdrop-blur-sm transition-colors hover:bg-primary-foreground/20">Book your Hajj</Link>
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs font-medium text-primary-foreground/75">
                <span className="inline-flex items-center gap-2"><ShieldCheck className="size-4 text-accent" />A clear plan at every step</span>
                <span className="inline-flex items-center gap-2"><HeartHandshake className="size-4 text-accent" />Support through the journey</span>
              </div>
            </div>
            <div className="mt-8 inline-flex items-center gap-3 rounded-2xl border border-primary-foreground/20 bg-primary/45 px-4 py-3 text-primary-foreground backdrop-blur-sm sm:absolute sm:bottom-9 sm:right-[max(calc((100vw-80rem)/2+2rem),2rem)] sm:mt-0">
              <span className="grid size-10 place-items-center rounded-xl bg-accent/20 text-accent"><Star className="size-5 fill-current" /></span>
              <span><span className="block text-sm font-semibold">Thoughtful, end to end</span><span className="block text-xs text-primary-foreground/70">Stay · transport · guidance</span></span>
            </div>
          </div>
        </section>

        <section className="relative z-10 mx-auto -mt-7 max-w-7xl px-5 sm:px-8">
          <div className="rounded-2xl border border-border bg-card p-4 shadow-xl shadow-foreground/5 sm:p-5">
            <div className="grid gap-3 md:grid-cols-[1.2fr_1fr_1fr_auto] md:items-end">
              <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">Departure city
                <span className="flex h-12 items-center gap-2 rounded-xl border border-input bg-background px-3 text-sm font-medium text-foreground"><MapPin className="size-4 text-primary" /><select aria-label="Departure city" className="min-w-0 flex-1 bg-transparent outline-hidden"><option>Delhi</option></select></span>
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">Travel season
                <span className="flex h-12 items-center gap-2 rounded-xl border border-input bg-background px-3 text-sm font-medium text-foreground"><CalendarDays className="size-4 text-primary" /><select aria-label="Travel season" className="min-w-0 flex-1 bg-transparent outline-hidden"><option>Hajj 2027</option><option>Hajj 2028</option></select></span>
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">Pilgrims
                <span className="flex h-12 items-center gap-2 rounded-xl border border-input bg-background px-3 text-sm font-medium text-foreground"><Users className="size-4 text-primary" /><select aria-label="Number of pilgrims" className="min-w-0 flex-1 bg-transparent outline-hidden"><option>1 pilgrim</option><option>2 pilgrims</option><option>3 pilgrims</option><option>4+ pilgrims</option></select></span>
              </label>
              <Link to="/packages" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">Find a package <ArrowRight className="size-4" /></Link>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <SectionHeading eyebrow="Find your fit" title="A stay for every kind of journey" copy="Choose the level of comfort and support that feels right for you and your family." />
            <Link to="/packages" className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-primary">Explore all packages <ArrowRight className="size-4" /></Link>
          </div>
          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { name: "Economy", detail: "The essentials, thoughtfully arranged", icon: WalletCards },
              { name: "Standard", detail: "A little more ease at every turn", icon: BadgeCheck },
              { name: "Premium", detail: "More room to rest and recharge", icon: Sparkles },
              { name: "VIP", detail: "An elevated, more personal stay", icon: Star },
            ].map(({ name, detail, icon: Icon }) => (
              <Link key={name} to="/packages" search={{ tier: name, q: undefined, budget: undefined, duration: undefined }} className="group rounded-2xl border border-border bg-card p-5 transition-all hover:border-primary/25 hover:shadow-md">
                <span className="grid size-11 place-items-center rounded-xl bg-primary/8 text-primary"><Icon className="size-5" /></span>
                <h3 className="mt-5 text-base font-semibold text-foreground">{name}</h3>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{detail}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary">View options <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" /></span>
              </Link>
            ))}
          </div>
        </section>

        <section className="bg-card py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <SectionHeading eyebrow="Curated for you" title="A few journeys to consider" copy="Clear inclusions, considered stays, and support that travels with you." />
              <Link to="/packages" className="inline-flex items-center gap-2 text-sm font-semibold text-primary">Compare all packages <ArrowRight className="size-4" /></Link>
            </div>
            <div className="mt-9 grid gap-5 lg:grid-cols-3">
              {packages.slice(0, 3).map((item) => <PackageCard key={item.id} item={item} />)}
            </div>
            
          </div>
        </section>

        <section className="mx-auto grid max-w-7xl gap-12 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[.95fr_1.05fr] lg:items-center">
          <div>
            <SectionHeading eyebrow="Care in the details" title="More peace of mind, from day one" copy="Planning a pilgrimage comes with many moving parts. HajjEase brings the important details into one calm, clear place." />
            <div className="mt-8 grid gap-5">
              {[
                [ShieldCheck, "A clear, guided plan", "Know what is next, from your first booking step to your journey home."],
                [HandHeart, "Support that understands", "Keep your family, documents, payments, and questions together."],
                [Users, "Together, wherever you go", "Group and family details stay easy to find when you need them."],
              ].map(([Icon, title, copy]) => {
                const FeatureIcon = Icon as LucideIcon;
                return <div key={title as string} className="flex gap-4"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/8 text-primary"><FeatureIcon className="size-5" /></span><div><h3 className="text-sm font-semibold text-foreground">{title as string}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{copy as string}</p></div></div>;
              })}
            </div>
          </div>
          <div className="relative">
            <img src="/hajj-ease-madinah.jpg" alt="Pilgrims walking through the peaceful courtyard in Madinah" width="1792" height="1008" loading="lazy" className="aspect-[1.12] w-full rounded-[1.75rem] object-cover" />
            <div className="absolute -bottom-5 left-4 right-4 rounded-2xl border border-border bg-card p-4 shadow-xl sm:left-auto sm:right-6 sm:w-[290px] sm:p-5">
              <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-accent/25 text-primary"><CalendarDays className="size-5" /></span><div><p className="text-sm font-semibold text-foreground">Everything in its place</p><p className="mt-0.5 text-xs text-muted-foreground">Your itinerary, one clear view</p></div></div>
            </div>
          </div>
        </section>

        <section className="bg-primary py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <SectionHeading eyebrow="A little more at ease" title="Stay close to what matters" copy="Stays are selected for comfort, rest, and practical access in both holy cities." light />
            <div className="mt-9 grid gap-5 md:grid-cols-2">
              {[
                { city: "Makkah", title: "A considered stay near the Haram", image: "/hajj-ease-hotel.jpg", distance: "Hotels from 350m" },
                { city: "Madinah", title: "Time to reflect, close to the Prophet’s Mosque", image: "/hajj-ease-madinah.jpg", distance: "Hotels from 550m" },
              ].map((stay) => <article key={stay.city} className="group overflow-hidden rounded-2xl border border-primary-foreground/15 bg-primary-foreground/5"><img src={stay.image} alt={`${stay.city} accommodation`} width="900" height="525" loading="lazy" className="aspect-[1.9] w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]" /><div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">{stay.city}</p><h3 className="mt-2 text-lg font-semibold text-primary-foreground">{stay.title}</h3></div><p className="inline-flex shrink-0 items-center gap-2 text-xs text-primary-foreground/70"><MapPin className="size-4 text-accent" />{stay.distance}</p></div></article>)}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <SectionHeading eyebrow="One step at a time" title="A simpler way to get ready" copy="The journey starts long before departure. We make the preparation feel more manageable." />
          <div className="mt-10 grid gap-5 md:grid-cols-4">
            {[
              ["01", "Choose your package", "Compare the details and find the stay that fits."],
              ["02", "Bring your family in", "Add each pilgrim and keep everyone's details together."],
              ["03", "Prepare at your pace", "Track documents, payments, and next steps in one place."],
              ["04", "Travel with confidence", "Keep your itinerary and group information close at hand."],
            ].map(([step, title, copy]) => <div key={step} className="relative rounded-2xl border border-border bg-card p-5"><span className="font-serif text-3xl text-accent">{step}</span><h3 className="mt-4 text-base font-semibold text-foreground">{title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{copy}</p></div>)}
          </div>
        </section>

        <section className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[.8fr_1.2fr]">
          <SectionHeading eyebrow="Good to know" title="A few helpful answers" copy="Explore a few common questions before you choose a package." />
          <div className="grid gap-3">
            {[
              ["What does a Hajj package usually include?", "Packages include accommodation in Makkah and Madinah, return flights, ground transport, group guidance, selected meals and preparation support. Each package page lists its exact inclusions."],
              ["Can I add family members to a booking?", "Yes. Add every traveller when you book, and keep their passport details and documents together in one booking until it is approved."],
              ["How do I pay, and can I pay in installments?", "After our team approves your booking you pay a 30% advance online, then the balance in scheduled installments. Payments are processed securely by our payment gateway."],
              ["How are my documents kept safe?", "Documents are uploaded to private storage and are only visible to you and authorised agency staff. They are never placed in public folders."],
            ].map(([question, answer]) => <details key={question} className="group rounded-xl border border-border bg-card px-5"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-sm font-semibold text-foreground marker:hidden">{question}<ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" /></summary><p className="pb-5 pr-8 text-sm leading-6 text-muted-foreground">{answer}</p></details>)}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 pb-16 sm:px-8 sm:pb-20">
          <div className="relative overflow-hidden rounded-[1.75rem] bg-primary px-6 py-10 sm:px-10 sm:py-12 lg:px-14">
            <div className="absolute -right-12 -top-20 size-64 rounded-full border border-primary-foreground/10" /><div className="absolute -right-4 -top-12 size-48 rounded-full border border-primary-foreground/10" />
            <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between"><div><Eyebrow light>Take the next step</Eyebrow><h2 className="max-w-xl font-serif text-3xl text-primary-foreground sm:text-4xl">Make room for what this journey means.</h2><p className="mt-3 max-w-lg text-sm leading-6 text-primary-foreground/70">Explore our packages, create your account and begin planning with HajjEase.</p></div><Link to="/packages" className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-6 text-sm font-semibold text-foreground">Explore packages <ArrowRight className="size-4" /></Link></div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
