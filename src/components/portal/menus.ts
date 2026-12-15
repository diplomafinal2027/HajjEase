import {
  Activity, ArrowDownRight, Bell, BookOpen, BriefcaseBusiness, Building2, Bus, CalendarDays, CheckCircle2, ClipboardCheck, CreditCard, FileCheck2, FileText,
  Fingerprint, Globe2, HandHeart, Headphones, Hotel, LayoutDashboard, PackageCheck, Plane, QrCode, Users, WalletCards, type LucideIcon,
} from "lucide-react";

export type PortalRole = "pilgrim" | "admin" | "staff";
export type NavItem = { label: string; slug: string; icon: LucideIcon };

export const portalMenus: Record<PortalRole, NavItem[]> = {
  pilgrim: [
    { label: "Overview", slug: "overview", icon: LayoutDashboard }, { label: "My Bookings", slug: "bookings", icon: BriefcaseBusiness }, { label: "My Family", slug: "family", icon: Users },
    { label: "Documents", slug: "documents", icon: FileCheck2 }, { label: "Payments", slug: "payments", icon: CreditCard }, { label: "Installments", slug: "installments", icon: WalletCards },
    { label: "Travel Itinerary", slug: "itinerary", icon: CalendarDays }, { label: "Digital Pilgrim ID", slug: "pilgrim-id", icon: QrCode }, { label: "Notifications", slug: "notifications", icon: Bell },
    { label: "Support", slug: "support", icon: Headphones }, { label: "My Profile", slug: "profile", icon: Fingerprint },
  ],
  admin: [
    { label: "Dashboard", slug: "dashboard", icon: LayoutDashboard }, { label: "Hajj Packages", slug: "packages", icon: PackageCheck }, { label: "Departures", slug: "departures", icon: Plane },
    { label: "Bookings", slug: "bookings", icon: BriefcaseBusiness }, { label: "Pilgrims", slug: "pilgrims", icon: Users }, { label: "Family & Groups", slug: "family-groups", icon: HandHeart },
    { label: "Document Verification", slug: "documents", icon: FileCheck2 }, { label: "Payments", slug: "payments", icon: CreditCard }, { label: "Installments", slug: "installments", icon: WalletCards },
    { label: "Refunds", slug: "refunds", icon: ArrowDownRight }, { label: "Hotels", slug: "hotels", icon: Hotel }, { label: "Room Allocation", slug: "rooms", icon: Building2 },
    { label: "Transport", slug: "transport", icon: Bus }, { label: "Travel Groups", slug: "groups", icon: Users }, { label: "Itinerary Management", slug: "itinerary", icon: CalendarDays },
    { label: "Notifications", slug: "notifications", icon: Bell }, { label: "Support Tickets", slug: "support", icon: Headphones }, { label: "Reports & Analytics", slug: "reports", icon: Activity },
    { label: "Staff Management", slug: "staff", icon: BriefcaseBusiness }, { label: "Settings", slug: "settings", icon: Globe2 }, { label: "Audit Logs", slug: "audit-logs", icon: ClipboardCheck },
  ],
  staff: [
    { label: "Staff Dashboard", slug: "dashboard", icon: LayoutDashboard }, { label: "Assigned Groups", slug: "groups", icon: Users }, { label: "Pilgrim Directory", slug: "pilgrims", icon: BookOpen },
    { label: "Group Details", slug: "group-details", icon: ClipboardCheck }, { label: "Itinerary", slug: "itinerary", icon: CalendarDays }, { label: "Attendance", slug: "attendance", icon: CheckCircle2 },
    { label: "Emergency Contacts", slug: "emergency", icon: Headphones }, { label: "Announcements", slug: "announcements", icon: Bell }, { label: "Incident Reports", slug: "incidents", icon: FileText },
    { label: "Profile", slug: "profile", icon: Fingerprint },
  ],
};
