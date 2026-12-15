import { createFileRoute, redirect } from "@tanstack/react-router";

import { PortalPage } from "../components/portal";
import { portalHome } from "../lib/portal-home";
import { getMe } from "../server/auth.fn";

export const Route = createFileRoute("/staff/$section")({
  beforeLoad: async ({ location }) => {
    const me = await getMe();
    if (!me) throw redirect({ to: "/login", search: { next: location.pathname } });
    if (me.role !== "staff") throw redirect({ href: portalHome(me.role) });
    return { me };
  },
  component: Page,
  head: () => ({ meta: [{ title: "Staff | HajjEase" }] }),
});

function Page() {
  const { section } = Route.useParams();
  const { me } = Route.useRouteContext();
  return <PortalPage role="staff" section={section} user={me} />;
}
