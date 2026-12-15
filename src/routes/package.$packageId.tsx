import { createFileRoute, notFound } from "@tanstack/react-router";

import { PackageDetailsPage } from "../components/public-pages";
import { getPackageFn } from "../server/catalog.fn";

export const Route = createFileRoute("/package/$packageId")({
  loader: async ({ params }) => {
    try {
      return await getPackageFn({ data: { slug: params.packageId } });
    } catch {
      throw notFound();
    }
  },
  component: () => <PackageDetailsPage item={Route.useLoaderData()} />,
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.name ?? "Package"} | HajjEase` }] }),
});
