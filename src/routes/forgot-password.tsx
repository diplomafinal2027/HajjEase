import { createFileRoute } from "@tanstack/react-router";

import { AuthPage } from "../components/auth-pages";

export const Route = createFileRoute("/forgot-password")({
  component: () => <AuthPage kind="forgot" />,
  head: () => ({ meta: [{ title: "Reset password | HajjEase" }] }),
});
