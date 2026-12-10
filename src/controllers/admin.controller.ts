import { Request, Response, NextFunction } from 'express';
import { AdminService } from '../services/adminService';
import { UserRole } from '../entities/User';

export class AdminController {
  static async listUsers(_req: Request, res: Response, next: NextFunction) {
    try {
      const users = await AdminService.getAllUsers();
      return res.status(200).json({ success: true, data: users });
    } catch (err) {
      return next(err);
    }
  }

  static async listTasks(_req: Request, res: Response, next: NextFunction) {
    try {
      const tasks = await AdminService.getAllTasksWithCreator();
      return res.status(200).json({ success: true, data: tasks });
    } catch (err) {
      return next(err);
    }
  }

  static async createUser(req: Request, res: Response, next: NextFunction) {
    try {
      const { name, email, password, role } = req.body as {
        name?: unknown;
        email?: unknown;
        password?: unknown;
        role?: unknown;
      };

      if (typeof name !== 'string' || name.trim().length < 2) {
        return res.status(400).json({ success: false, message: 'Name must be at least 2 characters' });
      }
      if (typeof email !== 'string' || !email.includes('@')) {
        return res.status(400).json({ success: false, message: 'Valid email is required' });
      }
      if (typeof password !== 'string' || password.length < 6) {
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
      }
      if (role !== 'admin' && role !== 'user') {
        return res.status(400).json({ success: false, message: 'Role must be "admin" or "user"' });
      }

      const created = await AdminService.createUser({
        name,
        email,
        password,
        role: role as UserRole,
      });

      return res.status(201).json({ success: true, data: created });
    } catch (err) {
      return next(err);
    }
  }

  static async updateRole(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = Number(req.params.id);
      const { role } = req.body as { role?: UserRole };

      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid user ID' });
      }
      if (role !== 'admin' && role !== 'user') {
        return res.status(400).json({ success: false, message: 'Role must be "admin" or "user"' });
      }

      const updated = await AdminService.updateUserRole(userId, role);
      return res.status(200).json({ success: true, data: updated });
    } catch (err) {
      return next(err);
    }
  }

  static async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = Number(req.params.id);
      const { isActive } = req.body as { isActive?: unknown };

      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid user ID' });
      }
      if (typeof isActive !== 'boolean') {
        return res.status(400).json({ success: false, message: 'isActive must be a boolean' });
      }

      const updated = await AdminService.updateUserStatus(userId, isActive);
      return res.status(200).json({ success: true, data: updated });
    } catch (err) {
      return next(err);
    }
  }
}