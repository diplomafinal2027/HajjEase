import { createFileRoute, notFound } from "@tanstack/react-router";

import { BookingPage } from "../components/public-pages";
import { getPackageFn } from "../server/catalog.fn";

export const Route = createFileRoute("/book/$packageId")({
  loader: async ({ params }) => {
    try {
      return await getPackageFn({ data: { slug: params.packageId } });
    } catch {
      throw notFound();
    }
  },
  component: () => <BookingPage item={Route.useLoaderData()} />,
  head: () => ({ meta: [{ title: "Plan your journey | HajjEase" }] }),
});
