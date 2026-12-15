import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches the public, booking, authentication, and portal pages", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const destinations = [
      ["/", "/"],
      ["/packages?tier=Premium", "/packages"],
      ["/about", "/about"],
      ["/contact", "/contact"],
      ["/login", "/login"],
      ["/register", "/register"],
      ["/forgot-password", "/forgot-password"],
      ["/reset-password", "/reset-password"],
      ["/verify-email", "/verify-email"],
      ["/api/health", "/api/health"],
      ["/package/safa", "/package/$packageId"],
      ["/book/safa", "/book/$packageId"],
      ["/pilgrim/overview", "/pilgrim/$section"],
      ["/pilgrim/installments", "/pilgrim/$section"],
      ["/admin/dashboard", "/admin/$section"],
      ["/staff/dashboard", "/staff/$section"],
    ] as const;

    for (const [url, expectedRouteId] of destinations) {
      const pathname = new URL(url, "http://localhost").pathname;
      const matches = router.matchRoutes(pathname);

      expect(matches.at(-1)?.routeId, pathname).toBe(expectedRouteId);
      expect(matches.at(-1)?.routeId, pathname).not.toBe(rootRouteId);
    }
  });
});
