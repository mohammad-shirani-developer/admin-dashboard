import type {
  Customer,
  Order,
  Product,
  User,
} from "@/app/dashboard/types";
import type {
  ProductWriteInput,
  UserWriteInput,
} from "@/app/lib/api-shapes";

/**
 * Browser-side data client (Phase 3).
 *
 * The old DummyJSON client (wire-format mappers, negative local ids for
 * unpersistable writes, session registries) is gone. Client components now
 * talk to OUR OWN /api/* route handlers, which return the domain types
 * directly and persist every write to PostgreSQL through app/lib/queries.ts.
 *
 * Server Components never use this module — they call app/lib/queries.ts
 * directly (no HTTP hop). That is also why every path here is relative:
 * relative fetches only run inside the browser.
 */

export type { UserWriteInput, ProductWriteInput } from "@/app/lib/api-shapes";

export class ApiError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/* Reads get the same hardening as before: a hard timeout and up to three
   attempts with a small backoff — only transient failures (network errors
   and 5xx) are retried, 4xx answers fail fast. */
const REQUEST_TIMEOUT_MS = 10_000;
const RETRY_DELAYS_MS = [500, 1_000] as const;

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

const isTransientError = (error: unknown): boolean =>
  !(error instanceof ApiError) ||
  error.status === undefined ||
  error.status >= 500;

/* Writes retry exactly ZERO times: a retried POST could create duplicate
   entities. Any failure surfaces to the mutation, which rolls the optimistic
   cache update back so the UI never lies about what the server accepted. */

async function requestApi<T>(
  path: string,
  init?: RequestInit & { attempts?: readonly number[] },
): Promise<T> {
  const delays = init?.attempts ?? RETRY_DELAYS_MS;
  let lastError: unknown;

  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    if (attempt > 0) {
      await sleep(delays[attempt - 1]);
    }

    let response: Response;
    try {
      response = await fetch(`/api${path}`, {
        ...init,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (cause) {
      lastError = new ApiError(
        `Network error while calling "/api${path}": ${
          cause instanceof Error ? cause.message : "unknown error"
        }`,
      );
      continue;
    }

    if (!response.ok) {
      /* Prefer the server's message (e.g. "A user with email ... already
         exists"), fall back to a status-derived one. */
      const payload = (await response
        .json()
        .catch(() => null)) as { message?: string } | null;
      lastError = new ApiError(
        payload?.message ??
          `Request "/api${path}" failed with status ${response.status}.`,
        response.status,
      );

      if (!isTransientError(lastError)) {
        throw lastError;
      }
      continue;
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new ApiError(`"/api${path}" returned invalid JSON.`);
    }
  }

  throw lastError;
}

/* ------------------------------- fetchers -------------------------------- */

export const fetchUsers = async (): Promise<User[]> => {
  const payload = await requestApi<{ users: User[] }>("/users");
  return payload.users;
};

export const fetchProducts = async (): Promise<Product[]> => {
  const payload = await requestApi<{ products: Product[] }>("/products");
  return payload.products;
};

export const fetchOrders = async (): Promise<Order[]> => {
  const payload = await requestApi<{ orders: Order[] }>("/orders");
  return payload.orders;
};

export const fetchCustomers = async (): Promise<Customer[]> => {
  const payload = await requestApi<{ customers: Customer[] }>("/customers");
  return payload.customers;
};

/* ------------------------------- mutations ------------------------------- */

/** POST /api/users — returns the created user with its REAL database id. */
export const createUser = async (input: UserWriteInput): Promise<User> => {
  const payload = await requestApi<{ user: User }>("/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    attempts: [],
  });
  return payload.user;
};

/** PUT /api/users/:id — persisted for real; the optimistic rollback only
 *  happens when THIS call fails, not when a fake API forgets. */
export const updateUser = async (user: User): Promise<User> => {
  const payload = await requestApi<{ user: User }>(`/users/${user.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
    }),
    attempts: [],
  });
  return payload.user;
};

/** DELETE /api/users/:id — real delete; the server protects the admin row. */
export const deleteUser = async (user: User): Promise<void> => {
  await requestApi<{ ok: boolean }>(`/users/${user.id}`, {
    method: "DELETE",
    attempts: [],
  });
};

/** POST /api/products — returns the created product with its REAL id. */
export const createProduct = async (
  input: ProductWriteInput,
): Promise<Product> => {
  const payload = await requestApi<{ product: Product }>("/products", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    attempts: [],
  });
  return payload.product;
};

/** PUT /api/products/:id — status stays derived from stock server-side. */
export const updateProduct = async (product: Product): Promise<Product> => {
  const payload = await requestApi<{ product: Product }>(
    `/products/${product.id}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: product.name,
        price: product.price,
        category: product.category,
        stock: product.stock,
        description: product.description,
        imageUrl: product.thumbnail,
      }),
      attempts: [],
    },
  );
  return payload.product;
};

/** DELETE /api/products/:id — 409 when the product is part of order history. */
export const deleteProduct = async (product: Product): Promise<void> => {
  await requestApi<{ ok: boolean }>(`/products/${product.id}`, {
    method: "DELETE",
    attempts: [],
  });
};
