import { setResponseStatus } from "@tanstack/react-start/server";

/** An error whose message is safe to show to the end user. */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly status: number = 400,
    public readonly code: string = "bad_request",
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const unauthorized = () => new AppError("Please sign in to continue.", 401, "unauthorized");
export const forbidden = () => new AppError("You do not have access to that.", 403, "forbidden");
export const notFound = (what = "Record") => new AppError(`${what} not found.`, 404, "not_found");

/**
 * Wrap a server-function handler: AppErrors are re-thrown with their friendly message,
 * anything unexpected is logged and replaced with a generic message (no internals leaked).
 */
export function guard<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  return async (...args: A): Promise<R> => {
    try {
      return await fn(...args);
    } catch (error) {
      if (error instanceof AppError) {
        try {
          setResponseStatus(error.status);
        } catch {
          /* not in a request context */
        }
        throw error;
      }
      console.error("[server error]", error);
      throw new Error("Something went wrong. Please try again.");
    }
  };
}
