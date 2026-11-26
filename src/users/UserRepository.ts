import { PrismaClient } from "../generated/prisma/client.js";
import { AuthUserStore, StoredUser } from "../fourni/auth/auth.js";
import { Role } from "../fourni/auth/crypto.js";
export class UserRepository implements AuthUserStore {
  constructor(private prisma: PrismaClient) {}
  async findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }
  async findById(id: number) {
    return this.prisma.user.findUnique({ where: { id } });
  }
  async create(data: {
    email: string;
    name: string;
    passwordHash: string;
    role: Role;
  }) {
    return this.prisma.user.create({ data });
  }
}
