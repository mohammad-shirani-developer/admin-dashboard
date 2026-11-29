import type { Product, ProductStatus, User } from "@/app/dashboard/types";

/**
 * Shared write-input contracts for the dashboard entities.
 *
 * Both sides of the Phase 3 split import these: the client-side API
 * client (app/lib/api.ts) serializes them, the server-side query layer
 * (app/lib/queries.ts) persists them, and the /api/* route handlers
 * validate them with the matching zod schemas.
 */

export type UserWriteInput = Pick<User, "name" | "email" | "role" | "status">;

export type ProductWriteInput = Pick<
  Product,
  "name" | "price" | "category" | "stock"
> & {
  description?: string;
  imageUrl?: string;
  /* The client form still sends status (it already validates it against
     stock before submit), but the server IGNORES it and re-derives the
     status from stock — stock stays the single source of truth. */
  status?: ProductStatus;
};
