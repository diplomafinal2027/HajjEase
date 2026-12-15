import { createFileRoute } from "@tanstack/react-router";

import { InfoPage } from "../components/info-pages";
import { getAgencyInfoFn } from "../server/catalog.fn";

export const Route = createFileRoute("/contact")({
  loader: () => getAgencyInfoFn(),
  component: () => <InfoPage page="contact" agency={Route.useLoaderData()} />,
  head: () => ({ meta: [{ title: "Contact | HajjEase" }] }),
});
