// Configuration de la CLI Prisma (Prisma 7) : schéma, migrations, seed, URL de la base.
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DB_URL ?? "file:./dev.db",
  },
});
