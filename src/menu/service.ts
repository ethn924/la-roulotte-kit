// ============================================
// LOGIQUE MÉTIER — SERVICES
// ============================================
// Contient la logique métier pure (tri, filtres, règles)
// NE connaît NI Express (req/res) NI Prisma
// Reçoit les Repositories via constructeur (injection)
// ============================================

import {
    CategoryRepository,
    Category,
    AllergenRepository,
    Allergen,
    DishRepository,
    Dish,
    DishFilters,
    PaginatedDishes,
    OrderRepository,
    Order,
    OrderFilters,
    PaginatedOrders,
    DishCreateInput,
    DishUpdateInput,
    OrderStatus,
} from "./repository.js";

// --- Category ---
/** Service pour la gestion des catégories */
export class CategoryService {
    constructor(private readonly categoryRepo: CategoryRepository) {}

    /** Récupère toutes les catégories triées par position */
    async getAll(): Promise<Category[]> {
        return this.categoryRepo.findAll();
    }
}

// --- Allergen ---
/** Service pour la gestion des allergènes */
export class AllergenService {
    constructor(private readonly allergenRepo: AllergenRepository) {}

    /** Récupère tous les allergènes triés par code */
    async getAll(): Promise<Allergen[]> {
        return this.allergenRepo.findAll();
    }
}

// --- Dish ---
/** Service pour la gestion des plats */
export class DishService {
    constructor(private readonly dishRepo: DishRepository) {}

    /**
     * Recherche paginée de plats avec filtres
     * Valide et normalise les paramètres de pagination
     */
    async getAll(filters: DishFilters): Promise<PaginatedDishes> {
        // Validate filters - normaliser les valeurs
        if (filters.page < 1) filters.page = 1;
        if (filters.pageSize < 1) filters.pageSize = 1;
        if (filters.pageSize > 50) filters.pageSize = 50;

        return this.dishRepo.findAll(filters);
    }

    /** Récupère un plat par son ID */
    async getById(id: number): Promise<Dish | null> {
        return this.dishRepo.findById(id);
    }

    /**
     * Crée un nouveau plat (admin)
     * Valide les données métier avant de déléguer au repository
     */
    async create(data: DishCreateInput): Promise<Dish> {
        // Validation métier
        if (!data.name || data.name.trim() === "") {
            const err = new Error("Nom du plat requis") as Error & { code: string; status: number };
            err.code = "VALIDATION_ERROR";
            err.status = 400;
            throw err;
        }
        if (data.priceCents <= 0) {
            const err = new Error("Prix doit être positif") as Error & { code: string; status: number };
            err.code = "VALIDATION_ERROR";
            err.status = 400;
            throw err;
        }
        if (data.priceCents < 50) {
            const err = new Error("Prix minimum : 50 centimes") as Error & { code: string; status: number };
            err.code = "VALIDATION_ERROR";
            err.status = 400;
            throw err;
        }
        if (!data.categoryId) {
            const err = new Error("Catégorie requise") as Error & { code: string; status: number };
            err.code = "VALIDATION_ERROR";
            err.status = 400;
            throw err;
        }

        return this.dishRepo.create(data);
    }

    /**
     * Met à jour un plat (admin)
     * Validation partielle des données
     */
    async update(id: number, data: DishUpdateInput): Promise<Dish | null> {
        // Vérifier que le plat existe
        const existing = await this.dishRepo.findById(id);
        if (!existing) {
            return null;
        }

        // Validation métier pour les champs fournis
        if (data.name !== undefined && (!data.name || data.name.trim() === "")) {
            const err = new Error("Nom du plat requis") as Error & { code: string; status: number };
            err.code = "VALIDATION_ERROR";
            err.status = 400;
            throw err;
        }
        if (data.priceCents !== undefined && data.priceCents <= 0) {
            const err = new Error("Prix doit être positif") as Error & { code: string; status: number };
            err.code = "VALIDATION_ERROR";
            err.status = 400;
            throw err;
        }
        if (data.priceCents !== undefined && data.priceCents < 50) {
            const err = new Error("Prix minimum : 50 centimes") as Error & { code: string; status: number };
            err.code = "VALIDATION_ERROR";
            err.status = 400;
            throw err;
        }
        if (data.categoryId !== undefined && !data.categoryId) {
            const err = new Error("Catégorie requise") as Error & { code: string; status: number };
            err.code = "VALIDATION_ERROR";
            err.status = 400;
            throw err;
        }

        return this.dishRepo.update(id, data);
    }

    /**
     * Supprime un plat (admin)
     * Échoue si le plat a déjà été commandé
     */
    async delete(id: number): Promise<{ success: boolean; reason?: string }> {
        return this.dishRepo.delete(id);
    }
}

// --- Order ---
/** Service pour la gestion des commandes */
export class OrderService {
    constructor(private readonly orderRepo: OrderRepository) {}

    /**
     * Crée une nouvelle commande
     * Valide les données avant de déléguer au repository
     */
    async create(
        userId: number,
        items: { dishId: number; quantity: number }[],
        note: string | undefined
    ): Promise<Order> {
        // Validation des entrées
        if (!items || items.length === 0) {
            const err = new Error("Au moins un plat requis") as Error & {
                code: string;
                status: number;
            };
            err.code = "VALIDATION_ERROR";
            err.status = 400;
            throw err;
        }

        const seen = new Set<number>();
        for (const item of items) {
            // Quantité entre 1 et 10
            if (item.quantity < 1 || item.quantity > 10) {
                const err = new Error("Quantité invalide (1-10)") as Error & {
                    code: string;
                    status: number;
                };
                err.code = "VALIDATION_ERROR";
                err.status = 400;
                throw err;
            }
            // Pas de doublons
            if (seen.has(item.dishId)) {
                const err = new Error("Plat en double") as Error & {
                    code: string;
                    status: number;
                };
                err.code = "VALIDATION_ERROR";
                err.status = 400;
                throw err;
            }
            seen.add(item.dishId);
        }

        // Vérifier la disponibilité et le stock avant de créer la commande
        const dishIds = items.map((i) => i.dishId);
        const dishes = await this.orderRepo.findDishesByIds?.(dishIds) ?? [];
        
        // Vérifier dispo et stock
        const unavailable: { dishId: number; reason: string }[] = [];
        for (const item of items) {
            const dish = dishes.find((d) => d.id === item.dishId);
            if (!dish) {
                unavailable.push({ dishId: item.dishId, reason: "NOT_FOUND" });
            } else if (!dish.available) {
                unavailable.push({ dishId: item.dishId, reason: "UNAVAILABLE" });
            } else if (dish.stock !== null && dish.stock < item.quantity) {
                unavailable.push({ dishId: item.dishId, reason: "OUT_OF_STOCK" });
            }
        }
        if (unavailable.length > 0) {
            const err = new Error("Plat indisponible ou inexistant") as Error & {
                code: string;
                status: number;
                details: { dishId: number; reason: string }[];
            };
            err.code = "DISH_UNAVAILABLE";
            err.status = 422;
            err.details = unavailable;
            throw err;
        }

        // Créer la commande
        const order = await this.orderRepo.create(userId, items, note);

        // Décrémenter le stock pour les plats avec stock limité
        const stockItems = items.filter((item) => {
            const dish = dishes.find((d) => d.id === item.dishId);
            return dish?.stock !== null;
        });
        if (stockItems.length > 0) {
            await this.orderRepo.decrementStock(stockItems);
        }

        return order;
    }

    /**
     * Liste paginée des commandes
     * Le repository gère la séparation client/staff
     */
    async getAll(
        userId: number,
        isStaff: boolean,
        filters: OrderFilters
    ): Promise<PaginatedOrders> {
        return this.orderRepo.findAll(userId, isStaff, filters);
    }

    /**
     * Récupère une commande par ID
     * Le repository vérifie les droits d'accès (client = ses commandes, staff = toutes)
     */
    async getById(id: number, userId: number, isStaff: boolean): Promise<Order | null> {
        return this.orderRepo.findById(id, userId, isStaff);
    }

    /**
     * Met à jour le statut d'une commande (cuisine/admin/client annulation)
     * Valide les transitions autorisées
     */
    async updateStatus(
        id: number,
        newStatus: OrderStatus,
        userId: number,
        isStaff: boolean
    ): Promise<Order | null> {
        // Transitions autorisées selon le statut actuel
        const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
            RECEIVED: ["PREPARING", "CANCELLED"],
            PREPARING: ["READY", "CANCELLED"],
            READY: ["PICKED_UP", "CANCELLED"],
            PICKED_UP: [],
            CANCELLED: [],
        };

        // Récupérer l'ordre actuel
        const order = await this.orderRepo.findById(id, userId, isStaff);
        if (!order) {
            const err = new Error("Commande non trouvée") as Error & { code: string; status: number };
            err.code = "NOT_FOUND";
            err.status = 404;
            throw err;
        }

        const currentStatus = order.status as OrderStatus;

        // Vérifier transition autorisée
        // Client ne peut qu'annuler (CANCELLED) et seulement si RECEIVED
        if (!isStaff) {
            if (newStatus !== "CANCELLED") {
                const err = new Error("Seule l'annulation est autorisée pour un client") as Error & { code: string; status: number };
                err.code = "FORBIDDEN";
                err.status = 403;
                throw err;
            }
            // Client ne peut annuler que si RECEIVED
            if (currentStatus !== "RECEIVED") {
                const err = new Error("Impossible d'annuler : la commande n'est plus au statut RECEIVED") as Error & { code: string; status: number };
                err.code = "INVALID_TRANSITION";
                err.status = 409;
                throw err;
            }
        }

        const allowed = allowedTransitions[currentStatus] || [];
        if (!allowed.includes(newStatus)) {
            const err = new Error(`Transition interdite : ${currentStatus} → ${newStatus}`) as Error & { code: string; status: number };
            err.code = "INVALID_TRANSITION";
            err.status = 409;
            throw err;
        }

        // Si annulation, restaurer le stock
        if (newStatus === "CANCELLED") {
            const stockItems = order.items
                .filter((item) => item.dish?.stock !== null)
                .map((item) => ({ dishId: item.dishId, quantity: item.quantity }));
            if (stockItems.length > 0) {
                await this.orderRepo.restoreStock(stockItems);
            }
        }

        // Délégation au repository
        return this.orderRepo.updateStatus(id, newStatus, userId, isStaff);
    }
}