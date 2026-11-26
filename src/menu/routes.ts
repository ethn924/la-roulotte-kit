// ============================================
// DÉFINITION DES ENDPOINTS — ROUTES DU DOMAINE MENU
// ============================================
// Utilise les controllers déjà instanciés dans le container
// Exporte un Router Express (menuRouter)
// Les routes de commandes nécessitent une authentification (requireAuth)
// ============================================

import { Router } from "express";
import { container } from "../container.js";

const menuRouter = Router();

/** Middleware d'authentification pour les routes protégées */
const authMiddleware = (req: any, res: any, next: any) => container.auth.requireAuth(req, res, next);

// --- Routes publiques ---

/** GET /categories — Liste toutes les catégories du menu */
menuRouter.get("/categories", (req, res) => container.categoryController.getAll(req, res));

/** GET /allergens — Liste tous les allergènes */
menuRouter.get("/allergens", (req, res) => container.allergenController.getAll(req, res));

/** GET /dishes — Recherche paginée de plats avec filtres */
menuRouter.get("/dishes", (req, res) => container.dishController.getAll(req, res));

/** GET /dishes/:id — Détail d'un plat */
menuRouter.get("/dishes/:id", (req, res) => container.dishController.getById(req, res));

// --- Routes protégées (authentification requise) ---

/** POST /orders — Crée une nouvelle commande */
menuRouter.post("/orders", authMiddleware, (req, res) => container.orderController.create(req, res));

/** GET /orders — Liste paginée des commandes (propres ou toutes si staff) */
menuRouter.get("/orders", authMiddleware, (req, res) => container.orderController.getAll(req, res));

/** GET /orders/:id — Détail d'une commande (client = ses commandes, staff = toutes) */
menuRouter.get("/orders/:id", authMiddleware, (req, res) => container.orderController.getById(req, res));

export { menuRouter };