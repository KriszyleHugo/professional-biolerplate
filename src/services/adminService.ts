import bcrypt from 'bcryptjs';
import { AppDataSource } from '../config/data-source';
import { User, UserRole } from '../entities/User';
import { Task } from '../entities/Task';

export interface CreateAdminUserInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

export class AdminService {
  static async getAllUsers() {
    const userRepo = AppDataSource.getRepository(User);
    return userRepo.find({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        isVerified: true,
        createdAt: true,
      },
      order: { id: 'ASC' },
    });
  }

  static async getAllTasksWithCreator() {
    const taskRepo = AppDataSource.getRepository(Task);
    const userRepo = AppDataSource.getRepository(User);

    const [tasks, users] = await Promise.all([
      taskRepo.find({ order: { createdAt: 'DESC' } }),
      userRepo.find({ select: { id: true, name: true, email: true } }),
    ]);

    const userMap = new Map(users.map((u) => [u.id, u]));

    return tasks.map((task) => ({
      ...task,
      user: userMap.get((task as Task & { userId?: number }).userId ?? 0) ?? null,
    }));
  }

  static async createUser(input: CreateAdminUserInput) {
    const userRepo = AppDataSource.getRepository(User);
    const normalizedEmail = input.email.trim().toLowerCase();

    const existing = await userRepo.findOne({ where: { email: normalizedEmail } });
    if (existing) {
      throw Object.assign(new Error('Email is already registered'), { status: 409 });
    }

    const hashedPassword = await bcrypt.hash(input.password, 10);

    const created = userRepo.create({
      name: input.name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: input.role,
      isActive: true,
      isVerified: true,
    });

    const saved = await userRepo.save(created);

    return {
      id: saved.id,
      name: saved.name,
      email: saved.email,
      role: saved.role,
      isActive: saved.isActive,
      isVerified: saved.isVerified,
      createdAt: saved.createdAt,
    };
  }

  static async updateUserRole(userId: number, role: UserRole) {
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });

    if (!user) {
      throw Object.assign(new Error('User not found'), { status: 404 });
    }

    user.role = role;
    const saved = await userRepo.save(user);

    return {
      id: saved.id,
      name: saved.name,
      email: saved.email,
      role: saved.role,
      isActive: saved.isActive,
      isVerified: saved.isVerified,
      createdAt: saved.createdAt,
    };
  }

  static async updateUserStatus(userId: number, isActive: boolean) {
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });

    if (!user) {
      throw Object.assign(new Error('User not found'), { status: 404 });
    }

    user.isActive = isActive;
    const saved = await userRepo.save(user);

    return {
      id: saved.id,
      name: saved.name,
      email: saved.email,
      role: saved.role,
      isActive: saved.isActive,
      isVerified: saved.isVerified,
      createdAt: saved.createdAt,
    };
  }
}