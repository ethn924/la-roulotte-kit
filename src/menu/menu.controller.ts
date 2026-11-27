// Controllers HTTP (appelés par menu/routes.ts) : valident req.body/params/query avec Zod, appellent service.ts et renvoient le JSON.

import { Response, Request } from "express";
import { z } from "zod";
import {
    CategoryService,
    AllergenService,
    DishService,
    OrderService,
} from "./menu.service.js";

// Schéma Zod pour valider une ligne de commande (rejet des champs inconnus)
const orderItemSchema = z.object({
    dishId: z.number().int().positive("dishId doit être un entier positif"),
    quantity: z.number().int().min(1, "quantity >= 1").max(10, "quantity <= 10"),
}).strict();

// Schéma Zod pour valider la création de commande
const orderCreateSchema = z.object({
    items: z.array(orderItemSchema).min(1, "Au moins un plat requis"),
    note: z.string().max(200, "note max 200 caractères").optional(),
}).strict();

// Schéma Zod pour mise à jour statut commande (cuisine/admin/client annulation)
const orderStatusSchema = z.object({
    status: z.enum(["RECEIVED", "PREPARING", "READY", "PICKED_UP", "CANCELLED"]),
}).strict();

// Schéma Zod pour création plat (admin)
const dishCreateSchema = z.object({
    name: z.string().min(1).max(100),
    description: z.string().max(500).optional().default(""),
    priceCents: z.number().int().min(50, "Prix minimum : 50 centimes"),
    available: z.boolean().default(true),
    stock: z.number().int().nonnegative().nullable().optional(),
    imageUrl: z.string().url().nullable().optional(),
    categoryId: z.number().int().positive(),
    allergens: z.array(z.string()).default([]),
}).strict();

// Schéma Zod pour modifier un plat (admin) — tous les champs optionnels, champs inconnus refusés
const dishUpdateSchema = z.object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).optional(),
    priceCents: z.number().int().positive().optional(),
    available: z.boolean().optional(),
    stock: z.number().int().nonnegative().nullable().optional(),
    imageUrl: z.string().url().nullable().optional(),
    categoryId: z.number().int().positive().optional(),
    allergens: z.array(z.string()).optional(),
}).strict();

/** Parse et borne les paramètres de pagination (page >= 1, pageSize entre 1 et 50) */
function parsePagination(query: Request["query"]): { page: number; pageSize: number; invalid: boolean } {
    const pageRaw = parseInt((query.page as string) || "1", 10);
    const pageSizeRaw = parseInt((query.pageSize as string) || "20", 10);
    return {
        page: Math.max(1, pageRaw),
        pageSize: Math.min(50, Math.max(1, pageSizeRaw)),
        invalid: pageRaw < 1 || pageSizeRaw > 50, // hors bornes → /dishes répond 400
    };
}

/** Controller pour les catégories */
export class CategoryController {
    constructor(private service: CategoryService) {}

    /** GET /categories — Liste toutes les catégories */
    async getAll(req: Request, res: Response): Promise<void> {
        try {
            const categories = await this.service.getAll();
            res.status(200).json(categories);
        } catch (error) {
            console.error("Erreur récupération catégories:", error);
            res.status(500).json({
                error: {
                    code: "INTERNAL_ERROR",
                    message: "Erreur lors de la récupération des catégories",
                },
            });
        }
    }
}

/** Controller pour les allergènes */
export class AllergenController {
    constructor(private service: AllergenService) {}

    /** GET /allergens — Liste tous les allergènes */
    async getAll(req: Request, res: Response): Promise<void> {
        try {
            const allergens = await this.service.getAll();
            res.status(200).json(allergens);
        } catch (error) {
            console.error("Erreur récupération allergènes:", error);
            res.status(500).json({
                error: {
                    code: "INTERNAL_ERROR",
                    message: "Erreur lors de la récupération des allergènes",
                },
            });
        }
    }
}

/** Controller pour les plats */
export class DishController {
    constructor(private service: DishService) {}

    /**
     * GET /dishes — Recherche paginée avec filtres
     * Query params: page, pageSize, category, available, allergenFree, q
     */
    async getAll(req: Request, res: Response): Promise<void> {
        try {
            const { page, pageSize, invalid } = parsePagination(req.query);
            if (invalid) {
                res.status(400).json({
                    error: {
                        code: "VALIDATION_ERROR",
                        message: "Paramètres invalides",
                        details: [
                            { path: "page", message: "Doit être >= 1" },
                            { path: "pageSize", message: "Doit être entre 1 et 50" },
                        ],
                    },
                });
                return;
            }

            // allergenFree: codes séparés par virgules
            const allergenFreeParam = req.query.allergenFree;
            let allergenFree: string[] | undefined = undefined;
            if (typeof allergenFreeParam === "string") {
                allergenFree = allergenFreeParam.split(",");
            } else if (Array.isArray(allergenFreeParam) && allergenFreeParam.length > 0) {
                const first = allergenFreeParam[0];
                if (typeof first === "string") {
                    allergenFree = first.split(",");
                }
            }

            // category: ID numérique
            const categoryParam = req.query.category;
            const categoryId = typeof categoryParam === "string" ? parseInt(categoryParam, 10) : undefined;

            // available: true/false string -> boolean
            const availableParam = req.query.available;
            const available = availableParam === "true" ? true : availableParam === "false" ? false : undefined;

            // q: recherche textuelle
            const qParam = req.query.q;
            const q = typeof qParam === "string" ? qParam : undefined;

            const filters = {
                categoryId,
                available,
                allergenFree,
                q,
                page,
                pageSize,
            };

            const result = await this.service.getAll(filters);
            res.status(200).json(result);
        } catch (error) {
            console.error("Erreur récupération plats:", error);
            res.status(500).json({
                error: {
                    code: "INTERNAL_ERROR",
                    message: "Erreur lors de la récupération des plats",
                },
            });
        }
    }

    /** GET /dishes/:id — Détail d'un plat */
    async getById(req: Request, res: Response): Promise<void> {
        try {
            const id = parseInt(String(req.params.id), 10);
            if (isNaN(id) || id < 1) {
                res.status(400).json({
                    error: {
                        code: "VALIDATION_ERROR",
                        message: "ID invalide",
                    },
                });
                return;
            }

            const dish = await this.service.getById(id);
            if (!dish) {
                res.status(404).json({
                    error: {
                        code: "NOT_FOUND",
                        message: "Plat non trouvé",
                    },
                });
                return;
            }

            res.status(200).json(dish);
        } catch (error) {
            console.error("Erreur récupération plat:", error);
            res.status(500).json({
                error: {
                    code: "INTERNAL_ERROR",
                    message: "Erreur lors de la récupération du plat",
                },
            });
        }
    }

    /**
     * POST /dishes — Crée un nouveau plat (admin)
     * Auth requise + staff, validation Zod stricte
     */
    async create(req: Request, res: Response): Promise<void> {
        try {
            const user = (req as any).user;
            if (!user) {
                res.status(401).json({
                    error: { code: "UNAUTHORIZED", message: "Non authentifié" },
                });
                return;
            }

            const parseResult = dishCreateSchema.safeParse(req.body);
            if (!parseResult.success) {
                const details = parseResult.error.issues.map((issue) => ({
                    path: issue.path.join("."),
                    message: issue.message,
                }));
                res.status(400).json({
                    error: {
                        code: "VALIDATION_ERROR",
                        message: "Données invalides",
                        details,
                    },
                });
                return;
            }

            const dish = await this.service.create(parseResult.data);

            res.status(201).location(`/dishes/${dish.id}`).json(dish);
        } catch (error: any) {
            // Le repository remonte des erreurs à code métier (CONFLICT, INVALID_REFERENCE, VALIDATION_ERROR)
            if (error.code === "CONFLICT") {
                res.status(409).json({
                    error: { code: "CONFLICT", message: "Nom déjà pris" },
                });
                return;
            }
            if (error.code === "INVALID_REFERENCE") {
                res.status(422).json({
                    error: { code: "INVALID_REFERENCE", message: error.message },
                });
                return;
            }
            if (error.code === "VALIDATION_ERROR") {
                res.status(400).json({
                    error: {
                        code: "VALIDATION_ERROR",
                        message: error.message,
                        details: error.details,
                    },
                });
                return;
            }
            console.error("Erreur création plat:", error);
            res.status(500).json({
                error: {
                    code: "INTERNAL_ERROR",
                    message: "Erreur lors de la création du plat",
                },
            });
        }
    }

    /**
     * PATCH /dishes/:id — Modifie un plat (admin)
     * L'authentification et le rôle admin sont vérifiés par la route.
     */
    async update(req: Request, res: Response): Promise<void> {
        try {
            const id = parseInt(String(req.params.id), 10);
            if (isNaN(id) || id < 1) {
                res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "ID invalide" } });
                return;
            }

            const parseResult = dishUpdateSchema.safeParse(req.body);
            if (!parseResult.success) {
                const details = parseResult.error.issues.map((issue) => ({
                    path: issue.path.join("."),
                    message: issue.message,
                }));
                res.status(400).json({
                    error: { code: "VALIDATION_ERROR", message: "Données invalides", details },
                });
                return;
            }

            // Corps vide : rien à modifier
            if (Object.keys(parseResult.data).length === 0) {
                res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Corps vide" } });
                return;
            }

            const dish = await this.service.update(id, parseResult.data);
            if (!dish) {
                res.status(404).json({ error: { code: "NOT_FOUND", message: "Plat non trouvé" } });
                return;
            }

            res.status(200).json(dish);
        } catch (error: any) {
            if (error.code === "CONFLICT") {
                res.status(409).json({ error: { code: "CONFLICT", message: "Nom déjà pris" } });
                return;
            }
            if (error.code === "INVALID_REFERENCE") {
                res.status(422).json({ error: { code: "INVALID_REFERENCE", message: error.message } });
                return;
            }
            console.error("Erreur modification plat:", error);
            res.status(500).json({
                error: { code: "INTERNAL_ERROR", message: "Erreur lors de la modification du plat" },
            });
        }
    }

    /**
     * DELETE /dishes/:id — Supprime un plat (admin)
     * Renvoie 204 si supprimé, 404 s'il n'existe pas, 409 s'il a déjà été commandé.
     */
    async delete(req: Request, res: Response): Promise<void> {
        try {
            const id = parseInt(String(req.params.id), 10);
            if (isNaN(id) || id < 1) {
                res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "ID invalide" } });
                return;
            }

            const result = await this.service.delete(id);
            if (!result.success) {
                if (result.reason === "NOT_FOUND") {
                    res.status(404).json({ error: { code: "NOT_FOUND", message: "Plat non trouvé" } });
                    return;
                }
                // HAS_ORDERS : le plat a déjà été commandé
                res.status(409).json({
                    error: { code: "CONFLICT", message: "Impossible de supprimer : le plat a déjà été commandé" },
                });
                return;
            }

            res.status(204).send();
        } catch (error) {
            console.error("Erreur suppression plat:", error);
            res.status(500).json({
                error: { code: "INTERNAL_ERROR", message: "Erreur lors de la suppression du plat" },
            });
        }
    }
}

/** Controller pour les commandes */
export class OrderController {
    constructor(private service: OrderService) {}

    /**
     * POST /orders — Crée une commande
     * Auth requise, validation stricte Zod, calcul prix côté serveur
     */
    async create(req: Request, res: Response): Promise<void> {
        try {
            const user = (req as any).user;
            if (!user) {
                res.status(401).json({
                    error: { code: "UNAUTHORIZED", message: "Non authentifié" },
                });
                return;
            }

            // Validation stricte du body (rejet des champs inconnus)
            const parseResult = orderCreateSchema.safeParse(req.body);
            if (!parseResult.success) {
                const details = parseResult.error.issues.map((issue) => ({
                    path: issue.path.join("."),
                    message: issue.message,
                }));
                res.status(400).json({
                    error: {
                        code: "VALIDATION_ERROR",
                        message: "Données invalides",
                        details,
                    },
                });
                return;
            }

            const { items, note } = parseResult.data;

            // Vérification doublons (défense en profondeur, Zod ne le fait pas)
            const seen = new Set<number>();
            for (const item of items) {
                if (seen.has(item.dishId)) {
                    res.status(400).json({
                        error: {
                            code: "VALIDATION_ERROR",
                            message: "Plat en double",
                            details: [{ path: "items", message: "Pas deux lignes pour le même plat" }],
                        },
                    });
                    return;
                }
                seen.add(item.dishId);
            }

            const order = await this.service.create(user.id, items, note);

            res.status(201).location(`/orders/${order.id}`).json(order);
        } catch (error: any) {
            // Erreur métier : plat indisponible/inexistant
            if (error.code === "DISH_UNAVAILABLE") {
                res.status(422).json({
                    error: {
                        code: "DISH_UNAVAILABLE",
                        message: "Plat indisponible ou inexistant",
                        details: error.details,
                    },
                });
                return;
            }
            // Stock insuffisant
            if (error.code === "OUT_OF_STOCK") {
                res.status(409).json({
                    error: {
                        code: "OUT_OF_STOCK",
                        message: "Stock insuffisant",
                        details: error.details,
                    },
                });
                return;
            }
            // Erreur de validation métier
            if (error.code === "VALIDATION_ERROR") {
                res.status(400).json({
                    error: {
                        code: "VALIDATION_ERROR",
                        message: error.message,
                        details: error.details,
                    },
                });
                return;
            }
            // Erreur inattendue
            console.error("Erreur création commande:", error);
            res.status(500).json({
                error: {
                    code: "INTERNAL_ERROR",
                    message: "Erreur lors de la création de la commande",
                },
            });
        }
    }

    /**
     * GET /orders — Liste paginée des commandes
     * Client = ses commandes, Staff = toutes
     * Query params: page, pageSize, status, sort
     */
    async getAll(req: Request, res: Response): Promise<void> {
        try {
            const user = (req as any).user;
            if (!user) {
                res.status(401).json({
                    error: { code: "UNAUTHORIZED", message: "Non authentifié" },
                });
                return;
            }

            // Pagination (bornes par défaut, pas de 400 ici)
            const { page, pageSize } = parsePagination(req.query);

            // Filtre status: liste de statuts séparés par virgules
            const statusParam = req.query.status;
            let status: string[] | undefined = undefined;
            if (typeof statusParam === "string") {
                status = statusParam.split(",");
            } else if (Array.isArray(statusParam) && statusParam.length > 0) {
                const first = statusParam[0];
                if (typeof first === "string") {
                    status = first.split(",");
                }
            }

            // Validation des valeurs de statut
            const validStatuses = ["RECEIVED", "READY", "PICKED_UP"];
            if (status && status.length > 0) {
                for (const s of status) {
                    if (!validStatuses.includes(s)) {
                        res.status(400).json({
                            error: {
                                code: "VALIDATION_ERROR",
                                message: "Statut invalide",
                                details: [{ path: "status", message: `Statut inconnu: ${s}` }],
                            },
                        });
                        return;
                    }
                }
            }

            // Tri: "createdAt" pour asc, sinon desc (défaut: plus récentes d'abord)
            const sortParam = req.query.sort;
            const sort = typeof sortParam === "string" ? sortParam : undefined;

            const filters = { status, sort, page, pageSize };
            const result = await this.service.getAll(user.id, user.role !== "CUSTOMER", filters);

            res.status(200).json(result);
        } catch (error) {
            console.error("Erreur récupération commandes:", error);
            res.status(500).json({
                error: {
                    code: "INTERNAL_ERROR",
                    message: "Erreur lors de la récupération des commandes",
                },
            });
        }
    }

    /** GET /orders/:id — Détail d'une commande (client = ses commandes, staff = toutes) */
    async getById(req: Request, res: Response): Promise<void> {
        try {
            const user = (req as any).user;
            if (!user) {
                res.status(401).json({
                    error: { code: "UNAUTHORIZED", message: "Non authentifié" },
                });
                return;
            }

            const id = parseInt(String(req.params.id), 10);
            if (isNaN(id) || id < 1) {
                res.status(400).json({
                    error: { code: "VALIDATION_ERROR", message: "ID invalide" },
                });
                return;
            }

            const order = await this.service.getById(id, user.id, user.role !== "CUSTOMER");
            if (!order) {
                res.status(404).json({
                    error: { code: "NOT_FOUND", message: "Commande non trouvée" },
                });
                return;
            }

            res.status(200).json(order);
        } catch (error) {
            console.error("Erreur récupération commande:", error);
            res.status(500).json({
                error: {
                    code: "INTERNAL_ERROR",
                    message: "Erreur lors de la récupération de la commande",
                },
            });
        }
    }

    /**
     * PATCH /orders/:id/status — Change le statut d'une commande (cuisine/admin/client annulation)
     * Auth requise, validation Zod, transitions autorisées
     */
    async updateStatus(req: Request, res: Response): Promise<void> {
        try {
            const user = (req as any).user;
            if (!user) {
                res.status(401).json({
                    error: { code: "UNAUTHORIZED", message: "Non authentifié" },
                });
                return;
            }

            const id = parseInt(String(req.params.id), 10);
            if (isNaN(id) || id < 1) {
                res.status(400).json({
                    error: { code: "VALIDATION_ERROR", message: "ID invalide" },
                });
                return;
            }

            // Validation Zod du body
            const parseResult = orderStatusSchema.safeParse(req.body);
            if (!parseResult.success) {
                const details = parseResult.error.issues.map((issue) => ({
                    path: issue.path.join("."),
                    message: issue.message,
                }));
                res.status(400).json({
                    error: {
                        code: "VALIDATION_ERROR",
                        message: "Données invalides",
                        details,
                    },
                });
                return;
            }

            const { status } = parseResult.data;

            const order = await this.service.updateStatus(
                id,
                status,
                user.id,
                user.role !== "CUSTOMER"
            );

            if (!order) {
                res.status(404).json({
                    error: { code: "NOT_FOUND", message: "Commande non trouvée" },
                });
                return;
            }

            res.status(200).json(order);
        } catch (error: any) {
            if (error.code === "NOT_FOUND") {
                res.status(404).json({
                    error: { code: "NOT_FOUND", message: error.message },
                });
                return;
            }
            if (error.code === "INVALID_TRANSITION") {
                res.status(409).json({
                    error: {
                        code: "INVALID_TRANSITION",
                        message: error.message,
                    },
                });
                return;
            }
            if (error.code === "FORBIDDEN") {
                res.status(403).json({
                    error: { code: "FORBIDDEN", message: error.message },
                });
                return;
            }
            if (error.code === "VALIDATION_ERROR") {
                res.status(400).json({
                    error: {
                        code: "VALIDATION_ERROR",
                        message: error.message,
                        details: error.details,
                    },
                });
                return;
            }
            console.error("Erreur mise à jour statut:", error);
            res.status(500).json({
                error: {
                    code: "INTERNAL_ERROR",
                    message: "Erreur lors de la mise à jour du statut",
                },
            });
        }
    }
}