import type { z } from "zod";

import { AppError } from "./errors.server";

/** Adapt a zod schema to a TanStack Start input validator with friendly error messages. */
export const v =
  <S extends z.ZodType>(schema: S) =>
  (input: unknown): z.output<S> => {
    const result = schema.safeParse(input);
    if (!result.success) {
      const issue = result.error.issues[0];
      const field = issue?.path.join(".");
      throw new AppError(issue ? `${field ? `${field}: ` : ""}${issue.message}` : "Invalid input.", 400, "invalid_input");
    }
    return result.data;
  };
