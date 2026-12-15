import { createFileRoute } from "@tanstack/react-router";

import { HomePage } from "../components/home-page";
import { listPackagesFn } from "../server/catalog.fn";

export const Route = createFileRoute("/")({
  loader: () => listPackagesFn(),
  component: Home,
  head: () => ({ meta: [{ title: "HajjEase | Your sacred journey, thoughtfully organized" }] }),
});

function Home() {
  return <HomePage packages={Route.useLoaderData()} />;
}
