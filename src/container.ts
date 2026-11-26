/*
 Fichier container, endroit unique pour créer le PrismaClient
 Et il le passe à tous les repos qui en ont besoin
 Composition root, On assemble et on instancie tout ce dont l'app a besoin
 1 seule fois au démarrage

 Il doit :
  - valider la config
  - créer nos singletons ainsi que nos repositories et l'objet d'authentification
  - s'occuper des dépendances
  - exporter un objet container importé par tout le reste de l'app pour avoir les accès
*/

import { createAuth } from "./fourni/auth/index.js";
import { PrismaClient } from "./generated/prisma/client.js";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { UserRepository } from "./users/UserRepository.js";

// --------------------------------------------------
// CONFIGURATION
// --------------------------------------------------

// D'abord faut qu'on récupère les variables de env

const jwtSecret = process.env.JWT_SECRET; // Secret

let jwtExpiresIn = process.env.JWT_EXPIRES_IN; // Facultatif mais on met

// Pareil que dbUrl on vérifie que c'est fiable et que c'est présent sinon si il est vide la valeur par défaut est 2h
if (jwtExpiresIn === null || jwtExpiresIn === undefined) {
  jwtExpiresIn = "2h";
}

let corsOrigin = process.env.CORS_ORIGIN;

if (corsOrigin === null || corsOrigin === undefined) {
  corsOrigin = "http://localhost:5173";
}

const corsOriginFinal = corsOrigin;

// --------------------------------------------------
// CONFIGURATION DE LA BASE DE DONNÉES
// --------------------------------------------------

// Variable qui va récupérer l'url de la BDD lu dans env
// Après on vérifie que c'est complet, sinon on utilise notre SQLite local
// Après on fourni à l'adapter qu'on va passer en argument pour le Singleton

let dbUrl = process.env.DB_URL;

if (dbUrl === null || dbUrl === undefined) {
  dbUrl = "file:./dev.db"; // Tu prends la BDD locale si t'as pas accès à celle distante
}

const dbUrlFinal = dbUrl;

/* Problème : Sur la version 7.10.1 de Prisma, pour instancier une connexion
via Singleton new PrismaClient bah il faut qu'on passe par un adapter
*/

const adapter = new PrismaBetterSqlite3({ url: dbUrlFinal });

const prisma = new PrismaClient({ adapter });

// --------------------------------------------------
// VALIDATION DE LA CONFIGURATION
// --------------------------------------------------

// La compo root fait qu'on vérifie d'abord qu'on a le secret et qu'il est valide

if (jwtSecret == null || jwtSecret.length < 16) {
  throw new Error("JWT_SECRET soit manquant soit invalide");
}

// --------------------------------------------------
// REPOSITORIES
// --------------------------------------------------

// repo

const repositories = { users: new UserRepository(prisma) };

// --------------------------------------------------
// AUTHENTIFICATION
// --------------------------------------------------

// auth

const auth = createAuth({
  users: new UserRepository(prisma),
  jwtSecret: jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN,
});

// --------------------------------------------------
// EXPORT DU CONTAINER
// --------------------------------------------------

// On exporte tout, plus tard on aura juste à rajouter des repos

export const container = {
  prisma,
  repositories,
  auth,
  config: { jwtSecret, jwtExpiresIn, corsOriginFinal },
};