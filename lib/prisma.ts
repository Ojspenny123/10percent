import { PrismaClient } from "@prisma/client";
import { boundedDatabaseUrl } from "@/lib/db-url";
import { loadLocalEnv } from "@/lib/env";

loadLocalEnv();

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

const url = boundedDatabaseUrl(process.env.DATABASE_URL);

export const prisma = globalForPrisma.prisma ?? new PrismaClient(url ? { datasources: { db: { url } } } : undefined);

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
