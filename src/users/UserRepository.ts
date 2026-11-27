// Repository utilisateur (branché dans container.ts pour le module auth fourni) : lit et crée les comptes dans Prisma.
import { PrismaClient } from "../generated/prisma/client.js";
import { AuthUserStore, StoredUser } from "../fourni/auth/auth.js";
import { Role } from "../fourni/auth/crypto.js";

export class UserRepository implements AuthUserStore {
    constructor(private prisma: PrismaClient) {}

    /** Recherche un utilisateur par email (pour login) */
    async findByEmail(email: string) {
        return this.prisma.user.findUnique({ where: { email } });
    }

    /** Recherche un utilisateur par ID (pour /auth/me) */
    async findById(id: number) {
        return this.prisma.user.findUnique({ where: { id } });
    }

    /** Crée un nouvel utilisateur (pour register) */
    async create(data: {
        email: string;
        name: string;
        passwordHash: string;
        role: Role;
    }) {
        return this.prisma.user.create({ data });
    }
}