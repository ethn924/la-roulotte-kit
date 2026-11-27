// Services métier (appelés par controller.ts) : appliquent les règles (tri, prix, transitions) et délèguent la BDD à repository.ts.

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
} from "./menu.repository.js";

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
     * La pagination est déjà validée par le controller
     */
    async getAll(filters: DishFilters): Promise<PaginatedDishes> {
        return this.dishRepo.findAll(filters);
    }

    /** Récupère un plat par son ID */
    async getById(id: number): Promise<Dish | null> {
        return this.dishRepo.findById(id);
    }

    /**
     * Crée un nouveau plat (admin)
     * Les données sont déjà validées par Zod (controller)
     */
    async create(data: DishCreateInput): Promise<Dish> {
        return this.dishRepo.create(data);
    }

    /** Modifie un plat (admin) — renvoie null s'il n'existe pas */
    async update(id: number, data: DishUpdateInput): Promise<Dish | null> {
        return this.dishRepo.update(id, data);
    }

    /** Supprime un plat (admin) */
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
     * Les entrées (quantité, doublons) sont déjà validées par Zod (controller).
     * Le repository vérifie la disponibilité, le stock et calcule le total dans une transaction.
     */
    async create(
        userId: number,
        items: { dishId: number; quantity: number }[],
        note: string | undefined
    ): Promise<Order> {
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

        // Règles validées : on passe le relais au repository pour mettre à jour la BDD (Prisma)
        return this.orderRepo.updateStatus(id, newStatus, userId, isStaff);
    }
}