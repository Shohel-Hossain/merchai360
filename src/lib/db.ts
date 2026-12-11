import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

// A small pool that is kept: opening a database connection from a serverless function is the slowest step.
const create = () => new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 8, idleTimeoutMillis: 60000, connectionTimeoutMillis: 15000, keepAlive: true }) });
const g = globalThis as unknown as { prisma?: ReturnType<typeof create> };
export const db = g.prisma ?? create();
g.prisma = db;
