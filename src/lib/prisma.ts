import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

function ensureWritableTmpSqlite() {
  const dbUrl = process.env.DATABASE_URL || "";
  if (!dbUrl.startsWith("file:/tmp/")) return;

  const targetPath = dbUrl.replace(/^file:/, "");
  if (fs.existsSync(targetPath)) return;

  const candidates = [
    path.join(process.cwd(), "prisma", "template.db"),
    path.join(process.cwd(), "prisma", "dev.db"),
  ];
  for (const src of candidates) {
    if (fs.existsSync(src)) {
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.copyFileSync(src, targetPath);
      break;
    }
  }
}

ensureWritableTmpSqlite();

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
