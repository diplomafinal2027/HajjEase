import { createFileRoute } from "@tanstack/react-router";

import { InfoPage } from "../components/info-pages";

export const Route = createFileRoute("/about")({
  component: () => <InfoPage page="about" />,
  head: () => ({ meta: [{ title: "Our approach | HajjEase" }] }),
});
