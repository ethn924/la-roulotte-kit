import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { hashPassword } from "../fourni/auth/crypto.js";

const adapter = new PrismaBetterSqlite3({ url: process.env.DB_URL ?? "file:./dev.db" });
const prisma = new PrismaClient({ adapter });

async function main() {
  const menu = JSON.parse(readFileSync(resolve("donnees/menu.json"), "utf-8"));

  // Seed users
  for (const u of menu.users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        email: u.email,
        name: u.name,
        passwordHash: await hashPassword(u.password),
        role: u.role,
      },
    });
  }

  console.log("Seed terminé : utilisateurs chargés.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
