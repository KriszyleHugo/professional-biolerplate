import jwt, { SignOptions } from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { AppDataSource } from '../config/data-source';
import { User, UserRole } from '../entities/User';
import { UnauthorizedError, ConflictError } from '../utils/errors';
import { config } from '../config/env';
import { createLogger } from '../utils/logger';

const logger = createLogger('AuthService');

interface LoginInput {
  email: string;
  password: string;
}

interface RegisterInput {
  name: string;
  email: string;
  password: string;
  age?: number | null;
}

export interface TokenPayload {
  userId: number;
  email: string;
  role: UserRole;
}

export interface AuthResponse {
  token: string;
  user: {
    id: number;
    email: string;
    name: string;
    role: UserRole;
  };
}

export class AuthService {
  private static getUserRepository() {
    return AppDataSource.getRepository(User);
  }

  static async register(input: RegisterInput): Promise<User> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const trimmedName = input.name.trim();

    const savedUser = await AppDataSource.transaction(async (manager) => {
      const userRepo = manager.getRepository(User);

      const existingUser = await userRepo.findOne({
        where: { email: normalizedEmail },
        select: { id: true },
      });

      if (existingUser) {
        throw new ConflictError('Email is already registered');
      }

      const existingCount = await userRepo.count();
      const assignedRole: UserRole = existingCount === 0 ? 'admin' : 'user';

      const hashedPassword = await bcrypt.hash(input.password, 10);

      const newUser = userRepo.create({
        name: trimmedName,
        email: normalizedEmail,
        password: hashedPassword,
        role: assignedRole,
        age: input.age ?? null,
        isActive: true,
        isVerified: false,
      });

      return userRepo.save(newUser);
    });

    logger.info('User registered', {
      userId: savedUser.id,
      email: savedUser.email,
      role: savedUser.role,
    });

    return savedUser;
  }

  static async login(input: LoginInput): Promise<AuthResponse> {
    const { email, password } = input;
    const normalizedEmail = email.trim().toLowerCase();
    const userRepository = this.getUserRepository();

    const user = await userRepository.findOne({
      where: { email: normalizedEmail },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        password: true,
        isActive: true,
        isVerified: true,
      },
    });

    if (!user) {
      logger.warn('Login attempt with non-existent email', { email: normalizedEmail });
      throw new UnauthorizedError('Invalid email or password');
    }

    if (!user.isVerified) {
      logger.warn('Login attempt for unverified account', { email: normalizedEmail });
      throw new UnauthorizedError(
        'Please verify your email address before logging in. Check your inbox for the verification link.'
      );
    }

    if (!user.isActive) {
      logger.warn('Login attempt for inactive account', { email: normalizedEmail });
      throw new UnauthorizedError('Account is deactivated');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      logger.warn('Login attempt with wrong password', { email: normalizedEmail });
      throw new UnauthorizedError('Invalid email or password');
    }

    const role: UserRole = user.role ?? 'user';

    const tokenPayload: TokenPayload = {
      userId: user.id,
      email: user.email,
      role,
    };

    const signOptions: SignOptions = {
      expiresIn: config.jwt.expiresIn as SignOptions['expiresIn'],
    };

    const token = jwt.sign(tokenPayload, config.jwt.secret, signOptions);

    logger.info('User logged in successfully', {
      userId: user.id,
      email: user.email,
      role,
    });

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role,
      },
    };
  }

  static async verifyToken(token: string): Promise<TokenPayload> {
    try {
      const decoded = jwt.verify(token, config.jwt.secret) as TokenPayload;
      return decoded;
    } catch (error) {
      const err = error as Error;
      if (err.name === 'TokenExpiredError') {
        throw new UnauthorizedError('Token has expired');
      }
      if (err.name === 'JsonWebTokenError') {
        throw new UnauthorizedError('Invalid token');
      }
      throw new UnauthorizedError('Authentication failed');
    }
  }

  static async getUserFromToken(token: string): Promise<User> {
    const decoded = await this.verifyToken(token);
    const userRepository = this.getUserRepository();

    const user = await userRepository.findOne({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        isVerified: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new UnauthorizedError('User not found');
    }

    if (!user.isActive) {
      throw new UnauthorizedError('Account is deactivated');
    }

    return user;
  }
}