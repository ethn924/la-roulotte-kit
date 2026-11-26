import { Router } from "express";

const router = Router();

// Route du statut de l'API
router.get("/health", (req, res) => res.json({ status: "ok" }));

router.get("/categories", (req, res) => res.json({}))

export { router };
