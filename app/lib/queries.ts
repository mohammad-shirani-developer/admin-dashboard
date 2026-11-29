import "server-only";

import { prisma } from "@/app/lib/prisma";
import {
  groupCustomerStats,
  toDomainCustomer,
  toDomainOrder,
  toDomainProduct,
  toDomainUser,
  type CustomerRow,
  type UserRow,
} from "@/app/lib/mappers";
import type { Customer, Order, Product, User } from "@/app/dashboard/types";
import type { UserWriteInput, ProductWriteInput } from "@/app/lib/api-shapes";

/**
 * Server-side data access for the dashboard (Phase 3).
 *
 * Server Components and route handlers call these functions DIRECTLY —
 * no HTTP hop. The browser only ever reaches the same data through the
 * /api/* route handlers, which are thin wrappers around this module.
 *
 * `server-only` guarantees this module never leaks into a client bundle:
 * importing it from client code becomes a build error instead of a
 * runtime "DATABASE_URL is undefined" surprise.
 */

/* --------------------------------- reads --------------------------------- */

export const listUsers = async (): Promise<User[]> => {
  const rows = await prisma.user.findMany({ orderBy: { id: "asc" } });
  return rows.map(toDomainUser);
};

export const listProducts = async (): Promise<Product[]> => {
  const rows = await prisma.product.findMany({ orderBy: { id: "asc" } });
  return rows.map(toDomainProduct);
};

export const listOrders = async (): Promise<Order[]> => {
  const rows = await prisma.order.findMany({
    include: { customer: true, items: { orderBy: { id: "asc" } } },
    orderBy: { id: "desc" },
  });
  return rows.map(toDomainOrder);
};

/** Customers joined with their real, derived sales stats (_count/_sum). */
export const listCustomers = async (): Promise<Customer[]> => {
  const [customerRows, statsRows] = await Promise.all([
    prisma.customer.findMany({ orderBy: { id: "asc" } }),
    prisma.order.groupBy({
      by: ["customerId"],
      _count: { _all: true },
      _sum: { total: true },
    }),
  ]);

  const salesByCustomerId = groupCustomerStats(statsRows);

  return customerRows.map((row: CustomerRow) =>
    toDomainCustomer(row, salesByCustomerId[row.id]),
  );
};

/* -------------------------------- writes --------------------------------- */

/* Emails are unique in the schema; translate the Prisma P2002 error into a
   clean, typed error instead of letting the API surface a raw 500. */
export class EmailAlreadyUsedError extends Error {
  constructor(email: string) {
    super(`A user with email "${email}" already exists`);
    this.name = "EmailAlreadyUsedError";
  }
}

const isUniqueViolation = (cause: unknown): boolean =>
  typeof cause === "object" &&
  cause !== null &&
  "code" in cause &&
  (cause as { code?: string }).code === "P2002";

export const createUser = async (input: UserWriteInput): Promise<User> => {
  try {
    const row = await prisma.user.create({
      data: {
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        role: input.role,
        status: input.status,
        /* Created panel accounts start without a password — granting one
           is a separate flow ("invite / set password", a later phase). */
        passwordHash: null,
      },
    });
    return toDomainUser(row satisfies UserRow);
  } catch (cause) {
    if (isUniqueViolation(cause)) {
      throw new EmailAlreadyUsedError(input.email);
    }
    throw cause;
  }
};

export const updateUser = async (
  id: number,
  input: UserWriteInput,
): Promise<User> => {
  try {
    const row = await prisma.user.update({
      where: { id },
      data: {
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        role: input.role,
        status: input.status,
      },
    });
    return toDomainUser(row);
  } catch (cause) {
    if (isUniqueViolation(cause)) {
      throw new EmailAlreadyUsedError(input.email);
    }
    throw cause;
  }
};

export const deleteUser = async (id: number): Promise<void> => {
  /* The admin account keeps the demo sign-in alive; the UI hides the delete
     action for it, and the server double-checks here. */
  if (id === 1) {
    throw new Error("The primary admin account cannot be deleted");
  }
  await prisma.user.delete({ where: { id } });
};

export const createProduct = async (
  input: ProductWriteInput,
): Promise<Product> => {
  const row = await prisma.product.create({
    data: {
      name: input.name.trim(),
      price: input.price,
      category: input.category,
      stock: input.stock,
      description: input.description?.trim() || null,
      thumbnail: input.imageUrl?.trim() || null,
    },
  });
  return toDomainProduct(row);
};

export const updateProduct = async (
  id: number,
  input: ProductWriteInput,
): Promise<Product> => {
  const row = await prisma.product.update({
    where: { id },
    data: {
      name: input.name.trim(),
      price: input.price,
      category: input.category,
      stock: input.stock,
      description: input.description?.trim() || null,
      thumbnail: input.imageUrl?.trim() || null,
    },
  });
  return toDomainProduct(row);
};

export class ProductInOrdersError extends Error {
  readonly orderItemCount: number;

  constructor(orderItemCount: number) {
    super(
      `This product appears in ${orderItemCount} order item(s) and cannot be deleted`,
    );
    this.name = "ProductInOrdersError";
    this.orderItemCount = orderItemCount;
  }
}

export const deleteProduct = async (id: number): Promise<void> => {
  /* OrderItem.productId is onDelete: Restrict — a product that appears in
     any order's history is preserved on purpose (order records must stay
     truthful). Surface that as a typed error the API turns into 409. */
  const referenced = await prisma.orderItem.count({
    where: { productId: id },
  });
  if (referenced > 0) {
    throw new ProductInOrdersError(referenced);
  }
  await prisma.product.delete({ where: { id } });
};
