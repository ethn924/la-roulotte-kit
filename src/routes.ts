// Router principal (appelé par app.ts) : monte /health, menu/routes.ts (via container) et le 404 final.

import { Router, Request, Response, NextFunction } from "express";
import { container } from "./container.js";

const router = Router();

router.get("/health", (req: Request, res: Response) => res.json({ status: "ok" }));
router.use(container.menuRouter);

// Doit rester en dernier pour attraper les routes inconnues
router.use((_req: Request, _res: Response, next: NextFunction) => {
    const err = new Error("Route non trouvée") as Error & { status?: number; code?: string };
    err.status = 404;
    err.code = "NOT_FOUND";
    next(err);
});

export { router };