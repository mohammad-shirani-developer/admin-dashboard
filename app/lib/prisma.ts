import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/app/generated/prisma/client";

/**
 * Prisma 7 needs a driver adapter instead of a bare connection string.
 * A single instance is reused across hot reloads (the classic Next.js
 * dev pattern) so you never exhaust Postgres connection slots.
 */
const globalForPrisma = globalThis as unknown as {
  prisma?: InstanceType<typeof PrismaClient>;
};

function createClient(): InstanceType<typeof PrismaClient> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set — copy .env.example to .env and fill it in.",
    );
  }
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
}

function getPrisma(): InstanceType<typeof PrismaClient> {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createClient();
  }
  return globalForPrisma.prisma;
}

/**
 * Lazy singleton. The client is built on the FIRST property access
 * (prisma.user.findMany(...)), never at import time.
 *
 * Why it matters: `next build` imports every route module during its
 * "collecting page data" phase. CI has no .env, so an eagerly created
 * client used to throw "DATABASE_URL is not set" and failed the build —
 * even though no query runs at build time. Route handlers (e.g. /api/auth/
 * login) import this module only for request-time use, so nothing here
 * may touch the environment until a real query happens.
 *
 * The Proxy keeps the same `prisma.<model>.<method>` call sites — no
 * importer had to change.
 */
export const prisma: InstanceType<typeof PrismaClient> = new Proxy(
  {} as InstanceType<typeof PrismaClient>,
  {
    get(_target, prop) {
      const instance = getPrisma();
      const value = Reflect.get(instance, prop) as unknown;
      if (typeof value === "function") {
        return (value as (...args: unknown[]) => unknown).bind(instance);
      }
      return value;
    },
    has(_target, prop) {
      return prop in getPrisma();
    },
  },
);
