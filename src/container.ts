/*
 Fichier container — Composition Root
 Endroit unique pour créer le PrismaClient et l'injecter partout
 Assemble et instancie tout ce dont l'app a besoin : 1 seule fois au démarrage

 Responsabilités :
  - Valider la configuration (env vars)
  - Créer les singletons (PrismaClient)
  - Instancier Repositories, Services, Controllers
  - Gérer les dépendances (injection)
  - Exporter un objet `container` importé par tout le reste de l'app
*/

import { createAuth } from "./fourni/auth/index.js";
import { PrismaClient } from "./generated/prisma/client.js";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { UserRepository } from "./users/UserRepository.js";
import {
    CategoryRepositoryPrisma,
    AllergenRepositoryPrisma,
    DishRepositoryPrisma,
    OrderRepositoryPrisma,
} from "./menu/repository.prisma.js";
import {
    CategoryService as CategoryServiceClass,
    AllergenService as AllergenServiceClass,
    DishService as DishServiceClass,
    OrderService as OrderServiceClass,
} from "./menu/service.js";
import {
    CategoryController as CategoryControllerClass,
    AllergenController as AllergenControllerClass,
    DishController as DishControllerClass,
    OrderController as OrderControllerClass,
} from "./menu/controller.js";
import { menuRouter } from "./menu/routes.js";

// --------------------------------------------------
// CONFIGURATION — Lecture et validation des variables d'environnement
// --------------------------------------------------

/** Secret JWT — obligatoire, min 16 caractères */
const jwtSecret = process.env.JWT_SECRET;

/** Expiration JWT — optionnel, défaut 2h */
let jwtExpiresIn = process.env.JWT_EXPIRES_IN;
if (jwtExpiresIn === null || jwtExpiresIn === undefined) {
    jwtExpiresIn = "2h";
}

/** Origine CORS autorisée — optionnel, défaut front local */
let corsOrigin = process.env.CORS_ORIGIN;
if (corsOrigin === null || corsOrigin === undefined) {
    corsOrigin = "http://localhost:5173";
}

/** Port HTTP — optionnel, défaut 3000 */
let portEnv = process.env.PORT;
let PORT;
if (portEnv === undefined || portEnv === null || portEnv === "") {
    PORT = 3000;
} else {
    PORT = Number(portEnv);
}

// --------------------------------------------------
// BASE DE DONNÉES — PrismaClient avec adapter SQLite
// --------------------------------------------------

/** URL de connexion — défaut SQLite local */
let dbUrl = process.env.DB_URL;
if (dbUrl === null || dbUrl === undefined) {
    dbUrl = "file:./dev.db";
}
const dbUrlFinal = dbUrl;

/** Adapter Better-SQLite3 requis par Prisma 7.10.1 pour le driver natif */
const adapter = new PrismaBetterSqlite3({ url: dbUrlFinal });

/** Singleton PrismaClient — unique instance pour toute l'app */
const prisma = new PrismaClient({ adapter });

// --------------------------------------------------
// VALIDATION CONFIG — Arrêt au démarrage si invalide
// --------------------------------------------------

if (jwtSecret == null || jwtSecret.length < 16) {
    throw new Error("JWT_SECRET soit manquant soit invalide (min 16 caractères)");
}

// --------------------------------------------------
// REPOSITORIES — Couche données (implémentations Prisma)
// --------------------------------------------------

/** Repository users partagé entre auth et commandes */
const userRepo = new UserRepository(prisma);

/** Tous les repositories injectés avec le même PrismaClient */
const repositories = {
    users: userRepo,
    categories: new CategoryRepositoryPrisma(prisma),
    allergens: new AllergenRepositoryPrisma(prisma),
    dishes: new DishRepositoryPrisma(prisma),
    orders: new OrderRepositoryPrisma(prisma),
};

// --------------------------------------------------
// SERVICES — Logique métier pure (sans Express, sans Prisma)
// --------------------------------------------------

const categoryService = new CategoryServiceClass(repositories.categories);
const categoryController = new CategoryControllerClass(categoryService);

const allergenService = new AllergenServiceClass(repositories.allergens);
const allergenController = new AllergenControllerClass(allergenService);

const dishService = new DishServiceClass(repositories.dishes);
const dishController = new DishControllerClass(dishService);

const orderService = new OrderServiceClass(repositories.orders);
const orderController = new OrderControllerClass(orderService);

// --------------------------------------------------
// AUTHENTIFICATION — Module fourni branché sur userRepo
// --------------------------------------------------

/** Module auth configuré avec notre UserRepository et config JWT */
const auth = createAuth({
    users: userRepo,
    jwtSecret,
    jwtExpiresIn,
});

// --------------------------------------------------
// EXPORT CONTAINER — Point d'accès unique pour toute l'app
// --------------------------------------------------

export const container = {
    prisma,
    repositories,
    auth,
    config: { jwtSecret, jwtExpiresIn, corsOrigin, PORT },
    categoryService,
    categoryController,
    allergenService,
    allergenController,
    dishService,
    dishController,
    orderService,
    orderController,
    menuRouter,
};