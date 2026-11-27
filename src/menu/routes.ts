// Routes HTTP du domaine menu/commandes (monté par src/routes.ts) : vérifie auth/admin puis appelle controller.ts.

import { Router } from "express";
import { container } from "../container.js";

const menuRouter = Router();

const authMiddleware = (req: any, res: any, next: any) => container.auth.requireAuth(req, res, next);

const requireAdmin = (req: any, res: any, next: any) => {
    if (req.user?.role !== "ADMIN") {
        res.status(403).json({
            error: { code: "FORBIDDEN", message: "Accès réservé aux administrateurs" }
        });
        return;
    }
    next();
};

// Routes publiques
menuRouter.get("/categories", (req, res) => container.categoryController.getAll(req, res));
menuRouter.get("/allergens", (req, res) => container.allergenController.getAll(req, res));
menuRouter.get("/dishes", (req, res) => container.dishController.getAll(req, res));
menuRouter.get("/dishes/:id", (req, res) => container.dishController.getById(req, res));

// Routes protégées (authentification requise)
menuRouter.post("/orders", authMiddleware, (req, res) => container.orderController.create(req, res));
menuRouter.get("/orders", authMiddleware, (req, res) => container.orderController.getAll(req, res));
menuRouter.get("/orders/:id", authMiddleware, (req, res) => container.orderController.getById(req, res));
menuRouter.patch("/orders/:id/status", authMiddleware, (req, res) => container.orderController.updateStatus(req, res));

// Routes admin
menuRouter.post("/dishes", authMiddleware, requireAdmin, (req, res) => container.dishController.create(req, res));

/** PATCH /dishes/:id — Met à jour un plat (admin) */
menuRouter.patch("/dishes/:id", authMiddleware, requireAdmin, (req, res) => container.dishController.update(req, res));

/** DELETE /dishes/:id — Supprime un plat (admin) */
menuRouter.delete("/dishes/:id", authMiddleware, requireAdmin, (req, res) => container.dishController.delete(req, res));

export { menuRouter };