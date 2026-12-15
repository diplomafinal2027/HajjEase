import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";

import { getMe } from "../server/auth.fn";

/** Friendly message for anything thrown by a server function. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message && !error.message.startsWith("{") && !error.message.startsWith("[")) {
    return error.message.length > 200 ? "Something went wrong. Please try again." : error.message;
  }
  return "Something went wrong. Please try again.";
}

export const meKey = ["me"] as const;

export function useMe() {
  return useQuery({ queryKey: meKey, queryFn: () => getMe(), staleTime: 30_000 });
}

/** Load data from a server function inside a component. */
export function useData<T>(key: QueryKey, fn: () => Promise<T>, options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: key, queryFn: fn, retry: false, ...options });
}

/**
 * Run a write action: shows a toast on success/failure and refreshes cached data.
 * `invalidate` lists query-key prefixes to refetch afterwards.
 */
export function useAction<I, O>(
  fn: (input: I) => Promise<O>,
  opts: { success?: string | ((out: O) => string | undefined); invalidate?: QueryKey[]; onSuccess?: (out: O) => void } = {},
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (out) => {
      const message = typeof opts.success === "function" ? opts.success(out) : opts.success;
      if (message) toast.success(message);
      await Promise.all((opts.invalidate ?? []).map((queryKey) => client.invalidateQueries({ queryKey })));
      opts.onSuccess?.(out);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export const safeNext = (value: string | undefined) => (value && value.startsWith("/") && !value.startsWith("//") ? value : undefined);
