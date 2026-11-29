import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/app/lib/session";
import {
  EmailAlreadyUsedError,
  ProductInOrdersError,
} from "@/app/lib/queries";

/**
 * Shared plumbing for the /api/* route handlers (Phase 3).
 *
 * Every handler: (1) requires a verified session — the proxy guards pages,
 * but API routes are fetched directly, so they re-check the cookie server-
 * side; (2) parses + validates the JSON body with zod; (3) maps typed query
 * errors to clean HTTP status codes without leaking internals.
 */

/* ------------------------------- auth guard ------------------------------- */

/** Returns a 401 response when there is no verified session, else null. */
export const unauthorizedResponse = async (): Promise<NextResponse | null> => {
  const session = await getSessionUser();
  if (session) {
    return null;
  }
  return NextResponse.json(
    { message: "Sign in to access the API" },
    { status: 401 },
  );
};

/* ----------------------------- body validation ---------------------------- */

export const userWriteSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.string().trim().min(3, "Email is required").email("Enter a valid email"),
  role: z.enum(["Admin", "Manager", "User"]),
  status: z.enum(["Active", "Inactive"]),
});

export const productWriteSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(160),
  price: z.number().min(0, "Price cannot be negative").max(10_000_000),
  category: z.enum(["Laptop", "Phone", "Headphones"]),
  stock: z.number().int("Stock must be a whole number").min(0).max(1_000_000),
  description: z.string().trim().max(4_000).optional(),
  imageUrl: z.string().trim().max(2_000).optional(),
});

type ParseResult<T> = { ok: true; data: T } | { ok: false; response: NextResponse };

export const parseJsonBody = async <S extends z.ZodTypeAny>(
  request: Request,
  schema: S,
): Promise<ParseResult<z.infer<S>>> => {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { message: "Invalid request body" },
        { status: 400 },
      ),
    };
  }

  const parsed = schema.safeParse(raw);
  if (parsed.success) {
    return { ok: true, data: parsed.data as z.infer<S> };
  }

  /* First issue wins — the form layer shows one error at a time. */
  const firstIssue = parsed.error.issues[0];
  return {
    ok: false,
    response: NextResponse.json(
      { message: firstIssue?.message ?? "Invalid request body" },
      { status: 400 },
    ),
  };
};

/* ------------------------------ error mapping ----------------------------- */

export class NotFoundError extends Error {
  constructor(entity: string) {
    super(`${entity} not found`);
    this.name = "NotFoundError";
  }
}

export const isPrismaNotFound = (cause: unknown): boolean =>
  typeof cause === "object" &&
  cause !== null &&
  "code" in cause &&
  (cause as { code?: string }).code === "P2025";

/**
 * Single place where typed domain errors become HTTP responses:
 *   404 — entity missing          409 — conflict (email taken, product in orders)
 *   500 — anything unexpected, with internals stripped away.
 */
export const errorResponse = (cause: unknown): NextResponse => {
  if (cause instanceof NotFoundError || isPrismaNotFound(cause)) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  if (cause instanceof EmailAlreadyUsedError) {
    return NextResponse.json({ message: cause.message }, { status: 409 });
  }

  if (cause instanceof ProductInOrdersError) {
    return NextResponse.json({ message: cause.message }, { status: 409 });
  }

  if (
    cause instanceof Error &&
    cause.message === "The primary admin account cannot be deleted"
  ) {
    return NextResponse.json({ message: cause.message }, { status: 409 });
  }

  console.error("[api] unhandled error:", cause);
  return NextResponse.json(
    { message: "Something went wrong, please try again" },
    { status: 500 },
  );
};
