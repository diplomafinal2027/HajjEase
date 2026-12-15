import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";

import { AuthPage } from "../components/auth-pages";
import { portalHome } from "../lib/portal-home";
import { getMe } from "../server/auth.fn";

export const Route = createFileRoute("/register")({
  validateSearch: z.object({ next: z.string().optional() }),
  beforeLoad: async () => {
    const me = await getMe();
    if (me) throw redirect({ href: portalHome(me.role) });
  },
  component: () => <AuthPage kind="register" next={Route.useSearch().next} />,
  head: () => ({ meta: [{ title: "Create account | HajjEase" }] }),
});
