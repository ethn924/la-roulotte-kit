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

        // Délégation au repository pour la création en base
        return this.orderRepo.create(userId, items, note);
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
}