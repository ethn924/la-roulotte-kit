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

/** Middleware pour vérifier que l'utilisateur est admin (pas CUSTOMER ni STAFF) */
const requireAdmin = (req: any, res: any, next: any) => {
    if (req.user?.role !== "ADMIN") {
        res.status(403).json({
            error: { code: "FORBIDDEN", message: "Accès réservé aux administrateurs" }
        });
        return;
    }
    next();
};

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

/** PATCH /orders/:id/status — Change le statut d'une commande (cuisine/admin/client annulation) */
menuRouter.patch("/orders/:id/status", authMiddleware, (req, res) => container.orderController.updateStatus(req, res));

// --- Routes admin (admin uniquement) ---

/** POST /dishes — Crée un nouveau plat */
menuRouter.post("/dishes", authMiddleware, requireAdmin, (req, res) => container.dishController.create(req, res));

/** PATCH /dishes/:id — Met à jour un plat (admin) */
menuRouter.patch("/dishes/:id", authMiddleware, requireAdmin, (req, res) => container.dishController.update(req, res));

/** DELETE /dishes/:id — Supprime un plat (admin) */
menuRouter.delete("/dishes/:id", authMiddleware, requireAdmin, (req, res) => container.dishController.delete(req, res));

export { menuRouter };