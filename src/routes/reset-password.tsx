import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { AuthPage } from "../components/auth-pages";

export const Route = createFileRoute("/reset-password")({
  validateSearch: z.object({ token: z.string().optional() }),
  component: () => <AuthPage kind="reset" token={Route.useSearch().token} />,
  head: () => ({ meta: [{ title: "Choose a new password | HajjEase" }] }),
});
