import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { PackagesPage, type PackageSearch } from "../components/public-pages";
import { listPackagesFn } from "../server/catalog.fn";

export const Route = createFileRoute("/packages")({
  validateSearch: z.object({
    q: z.string().optional(),
    tier: z.string().optional(),
    budget: z.string().optional(),
    duration: z.string().optional(),
  }),
  loader: () => listPackagesFn(),
  component: PackagesRoute,
  head: () => ({ meta: [{ title: "Hajj packages | HajjEase" }] }),
});

function PackagesRoute() {
  const packages = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const onFilter = (field: keyof PackageSearch, value: string) => {
    void navigate({ to: ".", search: (previous) => ({ ...previous, [field]: value || undefined }), replace: true });
  };

  return <PackagesPage packages={packages} search={search} onFilter={onFilter} />;
}
