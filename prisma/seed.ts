import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { hashPassword } from "../src/fourni/auth/crypto.js";

const adapter = new PrismaBetterSqlite3({ url: process.env.DB_URL ?? "file:./dev.db" });
const prisma = new PrismaClient({ adapter });

async function main() {
  const menu = JSON.parse(readFileSync(resolve("donnees/menu.json"), "utf-8"));

  // Nettoyer les tables qui ne font pas partie du seed (pour éviter les données orphelines)
  await prisma.dishDishAllergen.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.dish.deleteMany();
  await prisma.allergen.deleteMany();
  await prisma.category.deleteMany();
  await prisma.user.deleteMany();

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

  // Seed categories
  for (const c of menu.categories) {
    await prisma.category.upsert({
      where: { name: c.name },
      update: { position: c.position },
      create: { name: c.name, position: c.position },
    });
  }

  // Seed allergens
  for (const a of menu.allergens) {
    await prisma.allergen.upsert({
      where: { code: a.code },
      update: { label: a.label },
      create: { code: a.code, label: a.label },
    });
  }

  // Seed dishes
  for (const d of menu.dishes) {
    const category = await prisma.category.findUnique({ where: { name: d.category } });
    if (!category) continue;

    const dish = await prisma.dish.upsert({
        where: { name: d.name },
        update: {
            description: d.description,
            priceCents: d.priceCents,
            available: d.available,
            stock: d.stock ?? null,
            imageUrl: d.imageUrl ?? null,
            categoryId: category.id,
        },
        create: {
            name: d.name,
            description: d.description,
            priceCents: d.priceCents,
            available: d.available,
            stock: d.stock ?? null,
            imageUrl: d.imageUrl ?? null,
            categoryId: category.id,
        },
    });

    // Link allergens
    if (d.allergens && d.allergens.length > 0) {
      const allergens = await prisma.allergen.findMany({
        where: { code: { in: d.allergens } },
      });
      for (const a of allergens) {
        await prisma.dishDishAllergen.upsert({
          where: { dishId_allergenId: { dishId: dish.id, allergenId: a.id } },
          update: {},
          create: { dishId: dish.id, allergenId: a.id },
        });
      }
    }
  }

  console.log("Seed terminé : utilisateurs, catégories, allergènes, plats chargés.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());