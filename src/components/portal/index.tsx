import { ENTITY_BY_SECTION } from "../../lib/admin-entities";
import { EmptyState } from "../ui-kit";
import {
  AdminAudit, AdminBookings, AdminDashboard, AdminDocuments, AdminInstallments, AdminNotifications, AdminPayments, AdminPilgrims, AdminRefunds, AdminReports,
  AdminSettings, AdminStaff, AdminSupport, EntityManager,
} from "./admin";
import { portalMenus, type PortalRole } from "./menus";
import { PilgrimBookings, PilgrimDocuments, PilgrimFamily, PilgrimId, PilgrimItinerary, PilgrimOverview, PilgrimPayments } from "./pilgrim";
import { NotificationsPanel, ProfilePanel, SupportPanel } from "./shared";
import { PortalShell, type PortalUser } from "./shell";
import { StaffAnnouncements, StaffDashboard, StaffEmergency, StaffGroups, StaffIncidents, StaffItinerary, StaffPilgrims } from "./staff";

function Content({ role, section }: { role: PortalRole; section: string }) {
  if (role === "pilgrim") {
    switch (section) {
      case "overview": return <PilgrimOverview />;
      case "bookings": return <PilgrimBookings />;
      case "family": return <PilgrimFamily />;
      case "documents": return <PilgrimDocuments />;
      case "payments": return <PilgrimPayments mode="payments" />;
      case "installments": return <PilgrimPayments mode="installments" />;
      case "itinerary": return <PilgrimItinerary />;
      case "pilgrim-id": return <PilgrimId />;
      case "notifications": return <NotificationsPanel eyebrow="Your HajjEase space" />;
      case "support": return <SupportPanel />;
      case "profile": return <ProfilePanel eyebrow="Your HajjEase space" />;
    }
  } else if (role === "staff") {
    switch (section) {
      case "dashboard": return <StaffDashboard />;
      case "groups": return <StaffGroups />;
      case "group-details": return <StaffGroups />;
      case "pilgrims": return <StaffPilgrims />;
      case "itinerary": return <StaffItinerary />;
      case "attendance": return <StaffPilgrims attendance />;
      case "emergency": return <StaffEmergency />;
      case "announcements": return <StaffAnnouncements />;
      case "incidents": return <StaffIncidents />;
      case "profile": return <ProfilePanel eyebrow="HajjEase staff" emergency={false} />;
    }
  } else {
    const entity = ENTITY_BY_SECTION[section];
    if (entity) return <EntityManager entity={entity} />;
    switch (section) {
      case "dashboard": return <AdminDashboard />;
      case "bookings": return <AdminBookings />;
      case "pilgrims": return <AdminPilgrims />;
      case "family-groups": return <AdminBookings familiesOnly />;
      case "documents": return <AdminDocuments />;
      case "payments": return <AdminPayments />;
      case "installments": return <AdminInstallments />;
      case "refunds": return <AdminRefunds />;
      case "notifications": return <AdminNotifications />;
      case "support": return <AdminSupport />;
      case "reports": return <AdminReports />;
      case "staff": return <AdminStaff />;
      case "settings": return <AdminSettings />;
      case "audit-logs": return <AdminAudit />;
    }
  }
  return <EmptyState title="Page not found" copy="This section doesn't exist." />;
}

export function PortalPage({ role, section, user }: { role: PortalRole; section: string; user: PortalUser }) {
  const known = portalMenus[role].some((i) => i.slug === section);
  return (
    <PortalShell role={role} section={known ? section : portalMenus[role][0]!.slug} user={user}>
      <Content role={role} section={section} />
    </PortalShell>
  );
}
