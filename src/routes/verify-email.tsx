import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { AuthPage } from "../components/auth-pages";

export const Route = createFileRoute("/verify-email")({
  validateSearch: z.object({ token: z.string().optional() }),
  component: () => <AuthPage kind="verify" token={Route.useSearch().token} />,
  head: () => ({ meta: [{ title: "Verify your email | HajjEase" }] }),
});
