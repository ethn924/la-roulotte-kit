// ============================================
// POINT D'ENTRÉE ROUTES — ROUTER PRINCIPAL
// ============================================
// Monte les sous-routers de chaque domaine (menu, orders, users...)
// Importe container pour accéder aux routers
// Exporte un Router unique monté dans app.ts
// ============================================

import { Router, Request, Response, NextFunction } from "express";
import { container } from "./container.js";

const router = Router();

/** GET /health — Health check de l'API */
router.get("/health", (req: Request, res: Response) => res.json({ status: "ok" }));

/** Routes du menu : /categories, /allergens, /dishes, /orders */
router.use(container.menuRouter);

/**
 * 404 pour routes inconnues - doit être en dernier
 * Transmet une erreur formatée au handler global d'erreurs
 */
router.use((_req: Request, _res: Response, next: NextFunction) => {
    const err = new Error("Route non trouvée") as Error & { status?: number; code?: string };
    err.status = 404;
    err.code = "NOT_FOUND";
    next(err);
});

export { router };