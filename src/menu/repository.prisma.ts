// ============================================
// COUCHE DONNÉES — IMPLÉMENTATION PRISMA
// ============================================
// Seul fichier qui importe PrismaClient et fait des requêtes BDD
// Implémente les interfaces (repository.ts)
// Reçoit PrismaClient via constructeur (injection de dépendance)
// ============================================

import { PrismaClient } from "../generated/prisma/client.js";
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
/** Implémentation Prisma du repository des catégories */
export class CategoryRepositoryPrisma implements CategoryRepository {
    constructor(private prisma: PrismaClient) {}

    /** Récupère toutes les catégories triées par position */
    findAll = async (): Promise<Category[]> => {
        const categories = await this.prisma.category.findMany({
            orderBy: { position: "asc" },
        });
        return categories.map((c): Category => ({
            id: c.id,
            name: c.name,
            position: c.position,
        }));
    };
}

// --- Allergen ---
/** Implémentation Prisma du repository des allergènes */
export class AllergenRepositoryPrisma implements AllergenRepository {
    constructor(private prisma: PrismaClient) {}

    /** Récupère tous les allergènes triés par code */
    findAll = async (): Promise<Allergen[]> => {
        const allergens = await this.prisma.allergen.findMany({
            orderBy: { code: "asc" },
        });
        return allergens.map((a): Allergen => ({
            id: a.id,
            code: a.code,
            label: a.label,
        }));
    };
}

/** Implémentation Prisma du repository des plats */
export class DishRepositoryPrisma implements DishRepository {
    constructor(private prisma: PrismaClient) {}

    /**
     * Recherche paginée de plats avec filtres
     * Note: le filtre texte 'q' est appliqué en JavaScript car Prisma/SQLite
     * ne gère pas bien le mode "insensitive" sur toutes les versions
     */
    findAll = async (filters: DishFilters): Promise<PaginatedDishes> => {
        const { categoryId, available, allergenFree, q, page, pageSize } = filters;

        // Construction de la clause WHERE Prisma
        const where: any = {};

        if (categoryId !== undefined) {
            where.categoryId = categoryId;
        }
        if (available !== undefined) {
            where.available = available;
        }
        // Filtre allergènes : exclure les plats qui ont l'un de ces allergènes
        if (allergenFree && allergenFree.length > 0) {
            where.allergens = {
                none: {
                    allergen: {
                        code: { in: allergenFree },
                    },
                },
            };
        }

        // Requête paginée avec jointures catégorie + allergènes
        const [items, total] = await Promise.all([
            this.prisma.dish.findMany({
                where,
                include: {
                    category: true,
                    allergens: { include: { allergen: true } },
                },
                orderBy: [{ category: { position: "asc" } }, { name: "asc" }],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prisma.dish.count({ where }),
        ]);

        // Filtrage par terme de recherche (insensible à la casse) en JavaScript
        let filteredItems = items;
        if (q) {
            const searchLower = q.toLowerCase();
            filteredItems = items.filter((d) => d.name.toLowerCase().includes(searchLower));
        }

        // Mapping vers le type de sortie (DTO)
        return {
            items: filteredItems.map((d): Dish => ({
                id: d.id,
                name: d.name,
                description: d.description,
                priceCents: d.priceCents,
                available: d.available,
                stock: d.stock,
                imageUrl: d.imageUrl,
                category: { id: d.category.id, name: d.category.name },
                allergens: d.allergens.map((da) => ({
                    code: da.allergen.code,
                    label: da.allergen.label,
                })),
            })),
            total: q ? filteredItems.length : total,
            page,
            pageSize,
        };
    };

    /** Récupère un plat par son ID avec ses relations */
    findById = async (id: number): Promise<Dish | null> => {
        const d = await this.prisma.dish.findUnique({
            where: { id },
            include: {
                category: true,
                allergens: { include: { allergen: true } },
            },
        });
        if (!d) return null;
        return {
            id: d.id,
            name: d.name,
            description: d.description,
            priceCents: d.priceCents,
            available: d.available,
            stock: d.stock,
            imageUrl: d.imageUrl,
            category: { id: d.category.id, name: d.category.name },
            allergens: d.allergens.map((da) => ({
                code: da.allergen.code,
                label: da.allergen.label,
            })),
        };
    };

    /** Crée un nouveau plat (admin) */
    create = async (data: DishCreateInput): Promise<Dish> => {
        // Vérifier que la catégorie existe
        const category = await this.prisma.category.findUnique({
            where: { id: data.categoryId },
        });
        if (!category) {
            const err = new Error("Catégorie inexistante") as Error & { code: string };
            err.code = "INVALID_REFERENCE";
            throw err;
        }

        // Vérifier que tous les allergènes existent
        if (data.allergens && data.allergens.length > 0) {
            const allergens = await this.prisma.allergen.findMany({
                where: { code: { in: data.allergens } },
            });
            if (allergens.length !== data.allergens.length) {
                const err = new Error("Allergène inexistant") as Error & { code: string };
                err.code = "INVALID_REFERENCE";
                throw err;
            }
        }

        try {
            const dish = await this.prisma.dish.create({
                data: {
                    name: data.name,
                    description: data.description,
                    priceCents: data.priceCents,
                    available: data.available ?? true,
                    stock: data.stock ?? null,
                    imageUrl: data.imageUrl ?? null,
                    categoryId: data.categoryId,
                    allergens: {
                        create: data.allergens.map((code: string) => ({
                            allergen: { connect: { code } },
                        })),
                    },
                },
                include: {
                    category: true,
                    allergens: { include: { allergen: true } },
                },
            });

            return this.mapDish(dish);
        } catch (error: any) {
            // Gestion erreur Prisma unique constraint (P2002) sur le nom
            if (error.code === "P2002" && error.meta?.target?.includes("name")) {
                const err = new Error("Nom déjà pris") as Error & { code: string };
                err.code = "CONFLICT";
                throw err;
            }
            throw error;
        }
    };

    private mapDish = (d: any): Dish => ({
        id: d.id,
        name: d.name,
        description: d.description,
        priceCents: d.priceCents,
        available: d.available,
        stock: d.stock,
        imageUrl: d.imageUrl,
        category: { id: d.category.id, name: d.category.name },
        allergens: d.allergens.map((da: any) => ({
            code: da.allergen.code,
            label: da.allergen.label,
        })),
    });

    /** Met à jour un plat (admin) */
    update = async (id: number, data: DishUpdateInput): Promise<Dish | null> => {
        // Vérifier que le plat existe
        const existing = await this.prisma.dish.findUnique({
            where: { id },
            include: { category: true, allergens: { include: { allergen: true } } },
        });
        if (!existing) {
            return null;
        }

        // Vérifier catégorie si fournie
        if (data.categoryId !== undefined) {
            const category = await this.prisma.category.findUnique({
                where: { id: data.categoryId },
            });
            if (!category) {
                const err = new Error("Catégorie inexistante") as Error & { code: string };
                err.code = "INVALID_REFERENCE";
                throw err;
            }
        }

        // Vérifier allergènes si fournis
        if (data.allergens !== undefined && data.allergens.length > 0) {
            const allergens = await this.prisma.allergen.findMany({
                where: { code: { in: data.allergens } },
            });
            if (allergens.length !== data.allergens.length) {
                const err = new Error("Allergène inexistant") as Error & { code: string };
                err.code = "INVALID_REFERENCE";
                throw err;
            }
        }

        // Construire les données de mise à jour
        const updateData: any = {};
        if (data.name !== undefined) updateData.name = data.name;
        if (data.description !== undefined) updateData.description = data.description;
        if (data.priceCents !== undefined) updateData.priceCents = data.priceCents;
        if (data.available !== undefined) updateData.available = data.available;
        if (data.stock !== undefined) updateData.stock = data.stock;
        if (data.imageUrl !== undefined) updateData.imageUrl = data.imageUrl;
        if (data.categoryId !== undefined) updateData.categoryId = data.categoryId;

        // Gérer les allergènes séparément (remplacement complet)
        if (data.allergens !== undefined) {
            updateData.allergens = {
                deleteMany: {},
                create: data.allergens.map((code: string) => ({
                    allergen: { connect: { code } },
                })),
            };
        }

        try {
            const dish = await this.prisma.dish.update({
                where: { id },
                data: updateData,
                include: {
                    category: true,
                    allergens: { include: { allergen: true } },
                },
            });

            return this.mapDish(dish);
        } catch (error: any) {
            // Gestion erreur Prisma unique constraint (P2002) sur le nom
            if (error.code === "P2002" && error.meta?.target?.includes("name")) {
                const err = new Error("Nom déjà pris") as Error & { code: string };
                err.code = "CONFLICT";
                throw err;
            }
            throw error;
        }
    };

    /** Supprime un plat (admin) — échoue si le plat a des OrderItem */
    delete = async (id: number): Promise<{ success: boolean; reason?: string }> => {
        // Vérifier que le plat existe
        const existing = await this.prisma.dish.findUnique({
            where: { id },
        });
        if (!existing) {
            return { success: false, reason: "NOT_FOUND" };
        }

        // Vérifier s'il y a des OrderItem liés à ce plat
        const orderItems = await this.prisma.orderItem.count({
            where: { dishId: id },
        });
        if (orderItems > 0) {
            return { success: false, reason: "HAS_ORDERS" };
        }

        // Supprimer les relations allergènes puis le plat
        await this.prisma.dishDishAllergen.deleteMany({
            where: { dishId: id },
        });
        await this.prisma.dish.delete({
            where: { id },
        });

        return { success: true };
    };
}

// --- Order ---
/** Implémentation Prisma du repository des commandes */
export class OrderRepositoryPrisma implements OrderRepository {
    constructor(private prisma: PrismaClient) {}

    /**
     * Crée une commande avec ses lignes
     * Vérifie la dispo des plats et calcule le total côté serveur
     */
    create = async (
        userId: number,
        items: { dishId: number; quantity: number }[],
        note: string | undefined
    ): Promise<Order> => {
        // Récupérer les plats concernés pour vérifier dispo et prix
        const dishIds = items.map((i) => i.dishId);
        const dishes = await this.prisma.dish.findMany({
            where: { id: { in: dishIds } },
        });

        // Vérifier dispo et existence
        const unavailable: { dishId: number; reason: string }[] = [];
        for (const item of items) {
            const dish = dishes.find((d) => d.id === item.dishId);
            if (!dish) {
                unavailable.push({ dishId: item.dishId, reason: "NOT_FOUND" });
            } else if (!dish.available) {
                unavailable.push({ dishId: item.dishId, reason: "UNAVAILABLE" });
            }
        }
        if (unavailable.length > 0) {
            const err = new Error("Dish unavailable") as Error & {
                code: string;
                details: { dishId: number; reason: string }[];
            };
            err.code = "DISH_UNAVAILABLE";
            err.details = unavailable;
            throw err;
        }

        // Calculer le total côté serveur (prix du moment)
        const totalCents = items.reduce((sum, item) => {
            const dish = dishes.find((d) => d.id === item.dishId)!;
            return sum + dish.priceCents * item.quantity;
        }, 0);

        // Création en base avec items imbriqués
        const order = await this.prisma.order.create({
            data: {
                userId,
                status: "RECEIVED",
                note,
                totalCents,
                items: {
                    create: items.map((item) => {
                        const dish = dishes.find((d) => d.id === item.dishId)!;
                        return {
                            dishId: item.dishId,
                            quantity: item.quantity,
                            unitPriceCents: dish.priceCents,
                        };
                    }),
                },
            },
            include: {
                items: { include: { dish: true } },
                user: true,
            },
        });

return this.mapOrder(order);
    };

    /** Décrémente le stock des plats commandés */
    decrementStock = async (items: { dishId: number; quantity: number }[]): Promise<void> => {
        await this.prisma.$transaction(
            items.map((item) =>
                this.prisma.dish.update({
                    where: { id: item.dishId },
                    data: {
                        stock: {
                            decrement: item.quantity,
                        },
                    },
                })
            )
        );
    };

    /** Restaure le stock des plats (pour annulation) */
    restoreStock = async (items: { dishId: number; quantity: number }[]): Promise<void> => {
        await this.prisma.$transaction(
            items.map((item) =>
                this.prisma.dish.update({
                    where: { id: item.dishId },
                    data: {
                        stock: {
                            increment: item.quantity,
                        },
                    },
                })
            )
        );
    }

    /** Récupère plusieurs plats par leurs IDs (pour vérification stock) */
    findDishesByIds = async (ids: number[]): Promise<{ id: number; available: boolean; stock: number | null }[]> => {
        const dishes = await this.prisma.dish.findMany({
            where: { id: { in: ids } },
            select: { id: true, available: true, stock: true },
        });
        return dishes;
    };

    /**
     * Met à jour le statut d'une commande (cuisine/admin/client annulation)
     * Vérifie les droits (client = ses commandes, staff = toutes)
     */
    updateStatus = async (
        id: number,
        status: OrderStatus,
        userId: number,
        isStaff: boolean
    ): Promise<Order | null> => {
        const order = await this.prisma.order.findUnique({
            where: { id },
            include: { user: true },
        });
        if (!order) return null;
        // Client ne peut modifier que SES commandes (annulation)
        // Staff peut tout modifier
        if (!isStaff && order.userId !== userId) return null;

        const updatedOrder = await this.prisma.order.update({
            where: { id },
            data: { status, updatedAt: new Date() },
            include: {
                items: { include: { dish: true } },
                user: true,
            },
        });

        return this.mapOrder(updatedOrder);
    };

    /**
     * Liste paginée des commandes
     * Filtre par utilisateur (client = ses commandes, staff = toutes)
     * Supporte filtre par statut et tri par date
     */
    findAll = async (
        userId: number,
        isStaff: boolean,
        filters: OrderFilters
    ): Promise<PaginatedOrders> => {
        const { status, sort, page, pageSize } = filters;

        // Construire la clause WHERE selon le rôle
        const where: any = isStaff ? {} : { userId };
        if (status && status.length > 0) {
            where.status = { in: status };
        }

        // Tri : asc si sort="createdAt", sinon desc (plus récentes d'abord)
        const orderBy = sort === "createdAt" ? { createdAt: "asc" as const } : { createdAt: "desc" as const };

        const [items, total] = await Promise.all([
            this.prisma.order.findMany({
                where,
                include: { items: { include: { dish: true } }, user: true },
                orderBy,
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prisma.order.count({ where }),
        ]);

        return {
            items: items.map(this.mapOrder),
            total,
            page,
            pageSize,
        };
    };

    /**
     * Récupère une commande par ID
     * Vérifie les droits : client = ses commandes, staff = toutes
     */
    findById = async (id: number, userId: number, isStaff: boolean): Promise<Order | null> => {
        const order = await this.prisma.order.findUnique({
            where: { id },
            include: { items: { include: { dish: true } }, user: true },
        });
        if (!order) return null;
        // Vérification d'autorisation
        if (!isStaff && order.userId !== userId) return null;
        return this.mapOrder(order);
    };

    /** Mappe un ordre Prisma (avec relations) vers le type Order de sortie */
    private mapOrder = (o: any): Order => ({
        id: o.id,
        status: o.status,
        note: o.note,
        totalCents: o.totalCents,
        createdAt: o.createdAt.toISOString(),
        updatedAt: o.updatedAt.toISOString(),
        customer: { id: o.user.id, name: o.user.name },
        items: o.items.map((item: any) => ({
            dishId: item.dishId,
            name: item.dish.name,
            quantity: item.quantity,
            unitPriceCents: item.unitPriceCents,
            lineTotalCents: item.unitPriceCents * item.quantity,
        })),
        paymentStatus: o.paymentStatus,
    });
}