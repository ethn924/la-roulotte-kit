// ============================================
// COUCHE DONNÉES — CONTRAT (Interface)
// ============================================
// Définit les interfaces et types pour Allergen, Dish, Order
// AUCUNE logique Prisma ici — juste le contrat
// L'implémentation Prisma est dans repository.prisma.ts
// ============================================

/** Catégorie de plats (ex: Burgers, Accompagnements) */
export type Category = {
    id: number;
    name: string;
    position: number; // ordre d'affichage dans le menu
};

/** Repository pour accéder aux catégories — interface sans implémentation */
export interface CategoryRepository {
    /** Récupère toutes les catégories triées par position */
    findAll(): Promise<Category[]>;
}

/** Allergène avec code technique et libellé affiché */
export type Allergen = {
    id: number;
    code: string;   // code technique (ex: "gluten", "lait")
    label: string;  // libellé pour l'affichage (ex: "Gluten", "Lait")
};

/** Repository pour accéder aux allergènes */
export interface AllergenRepository {
    /** Récupère tous les allergènes triés par code */
    findAll(): Promise<Allergen[]>;
}

/** Catégorie simplifiée pour inclusion dans un plat */
export type DishCategory = {
    id: number;
    name: string;
};

/** Allergène simplifié pour inclusion dans un plat */
export type DishAllergen = {
    code: string;
    label: string;
};

/** Plat complet avec sa catégorie et ses allergènes */
export type Dish = {
    id: number;
    name: string;
    description: string;
    priceCents: number;     // prix en centimes
    available: boolean;     // dispo à la vente
    stock: number | null;   // stock restant (null = illimité)
    imageUrl: string | null;
    category: DishCategory;
    allergens: DishAllergen[];
};

/** Filtres pour la recherche de plats */
export type DishFilters = {
    categoryId?: number;      // filtrer par catégorie
    available?: boolean;      // filtrer par dispo
    allergenFree?: string[];  // exclure plats contenant ces allergènes (codes)
    q?: string;               // recherche textuelle dans le nom
    page: number;             // page (1-indexed)
    pageSize: number;         // taille de page (max 50)
};

/** Résultat paginé de plats */
export type PaginatedDishes = {
    items: Dish[];
    total: number;
    page: number;
    pageSize: number;
};

/** Données pour créer un plat (admin) */
export type DishCreateInput = {
    name: string;
    description: string;
    priceCents: number;
    available?: boolean;
    stock?: number | null;
    imageUrl?: string | null;
    categoryId: number;
    allergens: string[];
};

/** Données pour mettre à jour un plat (admin) */
export type DishUpdateInput = {
    name?: string;
    description?: string;
    priceCents?: number;
    available?: boolean;
    stock?: number | null;
    imageUrl?: string | null;
    categoryId?: number;
    allergens?: string[];
};

/** Repository pour accéder aux plats */
export interface DishRepository {
    /** Recherche paginée de plats avec filtres */
    findAll(filters: DishFilters): Promise<PaginatedDishes>;
    /** Récupère un plat par son ID */
    findById(id: number): Promise<Dish | null>;
    /** Crée un nouveau plat (admin) */
    create(data: DishCreateInput): Promise<Dish>;
    /** Met à jour un plat (admin) */
    update(id: number, data: DishUpdateInput): Promise<Dish | null>;
    /** Supprime un plat (admin) — échoue si le plat a des OrderItem */
    delete(id: number): Promise<{ success: boolean; reason?: string }>;
}

/** Statuts possibles d'une commande */
export type OrderStatus = "RECEIVED" | "PREPARING" | "READY" | "PICKED_UP" | "CANCELLED";
/** Statuts de paiement */
export type PaymentStatus = "UNPAID" | "PAID";

/** Ligne de commande : un plat avec quantité et prix */
export type OrderItem = {
    dishId: number;
    name: string;             // nom du plat au moment de la commande
    quantity: number;
    unitPriceCents: number;   // prix unitaire en centimes
    lineTotalCents: number;   // prix total de la ligne (quantité × prix unitaire)
};

/** Client simplifié pour inclusion dans une commande */
export type OrderCustomer = {
    id: number;
    name: string;
};

/** Commande complète avec ses lignes et son client */
export type Order = {
    id: number;
    status: OrderStatus;
    note: string | null;
    totalCents: number;
    createdAt: string;        // ISO string
    updatedAt: string;        // ISO string
    customer: OrderCustomer;
    items: OrderItem[];
    paymentStatus: PaymentStatus;
};

/** Filtres pour la liste des commandes */
export type OrderFilters = {
    status?: string[];        // filtrer par statuts (ex: ["RECEIVED", "READY"])
    sort?: string;            // tri: "createdAt" (asc) ou undefined (desc)
    page: number;             // page (1-indexed)
    pageSize: number;         // taille de page
};

/** Résultat paginé de commandes */
export type PaginatedOrders = {
    items: Order[];
    total: number;
    page: number;
    pageSize: number;
};

/** Repository pour accéder aux commandes */
export interface OrderRepository {
    /** Crée une nouvelle commande pour un utilisateur */
    create(userId: number, items: { dishId: number; quantity: number }[], note: string | undefined): Promise<Order>;
    /** Liste paginée des commandes (propres au client ou toutes si staff) */
    findAll(userId: number, isStaff: boolean, filters: OrderFilters): Promise<PaginatedOrders>;
    /** Récupère une commande par ID (visible par son client ou par le staff) */
    findById(id: number, userId: number, isStaff: boolean): Promise<Order | null>;
    /** Met à jour le statut d'une commande (cuisine/admin/client annulation) */
    updateStatus(id: number, status: OrderStatus, userId: number, isStaff: boolean): Promise<Order | null>;
    /** Décrémente le stock des plats commandés (dans une transaction) */
    decrementStock(items: { dishId: number; quantity: number }[]): Promise<void>;
    /** Restaure le stock des plats (pour annulation) */
    restoreStock(items: { dishId: number; quantity: number }[]): Promise<void>;
    /** Récupère plusieurs plats par leurs IDs (pour vérification stock) */
    findDishesByIds(ids: number[]): Promise<{ id: number; available: boolean; stock: number | null }[]>;
}