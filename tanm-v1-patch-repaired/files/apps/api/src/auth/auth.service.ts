import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { AuditService } from '../audit/audit.service.js';
import { MailService } from '../mail/mail.service.js';
import { PrismaService } from '../prisma.service.js';
import { ChangePasswordDto } from './dto/password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { PermissionsService } from './permissions.service.js';

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');
export const REFRESH_REUSE_GRACE_MS = 10_000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  // Used to equalise response time when the email does not exist (reduces account enumeration).
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly permissions: PermissionsService,
  ) {}

  get refreshTtlMs(): number {
    return Number(this.config.get<string>('REFRESH_TOKEN_DAYS') ?? 30) * 24 * 60 * 60 * 1000;
  }

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await argon2.hash(dto.password);

    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName: dto.firstName?.trim() || null,
        lastName: dto.lastName?.trim() || null,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        isActive: true,
        createdAt: true,
      },
    });

    return user;
  }

  async validateCredentials(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user || !user.isActive) {
      this.dummyHash ??= argon2.hash('timing-equaliser-not-a-real-password');
      await argon2.verify(await this.dummyHash, dto.password).catch(() => false);
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordValid = await argon2.verify(
      user.passwordHash,
      dto.password,
    );

    if (!passwordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      isActive: user.isActive,
      createdAt: user.createdAt,
    };
  }

  signAccessToken(user: { id: string; email: string }) {
    return this.jwtService.signAsync({ sub: user.id, email: user.email });
  }

  async login(dto: LoginDto) {
    const user = await this.validateCredentials(dto);
    const accessToken = await this.signAccessToken(user);
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }).catch(() => undefined);

    return {
      accessToken,
      user,
    };
  }

  // ---- refresh-token sessions (rotation with reuse detection) ----

  async createRefreshToken(userId: string, userAgent?: string): Promise<string> {
    const token = newToken();
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + this.refreshTtlMs),
        userAgent: userAgent?.slice(0, 250) ?? null,
      },
    });
    return token;
  }

  async rotateRefreshToken(token: string, userAgent?: string) {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { select: { id: true, email: true, isActive: true } } },
    });
    if (!stored) throw new UnauthorizedException('Session expired');
    if (stored.revokedAt) {
      // Two tabs can legitimately refresh at the same instant: tolerate a just-rotated token briefly.
      if (Date.now() - stored.revokedAt.getTime() < REFRESH_REUSE_GRACE_MS) {
        throw new UnauthorizedException('Session expired');
      }
      // Otherwise a revoked token was presented again: treat as possible theft and end every session.
      await this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.record({ actorId: stored.userId, action: 'auth.refresh_reuse_detected', entityType: 'User', entityId: stored.userId });
      throw new UnauthorizedException('Session expired');
    }
    if (stored.expiresAt.getTime() <= Date.now() || !stored.user.isActive) {
      throw new UnauthorizedException('Session expired');
    }
    await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
    const refreshToken = await this.createRefreshToken(stored.userId, userAgent);
    const accessToken = await this.signAccessToken(stored.user);
    return { accessToken, refreshToken };
  }

  async revokeRefreshToken(token: string | undefined) {
    if (!token) return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // ---- password reset / change ----

  async requestPasswordReset(emailInput: string) {
    const email = emailInput.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, email: true, isActive: true } });
    // Always respond identically so the endpoint cannot be used to discover accounts.
    if (!user || !user.isActive) return { ok: true };

    const token = newToken();
    await this.prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
    });
    const base = this.config.get<string>('WEB_APP_URL') ?? 'http://localhost:3000';
    const link = `${base}/reset-password?token=${token}`;
    const status = await this.mail.send({
      to: user.email,
      subject: 'Reset your TANM password',
      text: `We received a request to reset your TANM password.\n\nUse this link within 1 hour:\n${link}\n\nIf you did not ask for this, you can ignore this email.`,
    });
    if (status === 'SKIPPED' && this.config.get<string>('DEV_LOG_RESET_LINKS') === 'true') {
      this.logger.warn(`[DEV ONLY] Password reset link for ${user.email}: ${link}`);
    }
    await this.audit.record({ actorId: user.id, action: 'auth.password_reset_requested', entityType: 'User', entityId: user.id });
    return { ok: true };
  }

  async resetPassword(token: string, newPassword: string) {
    const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('This reset link is invalid or has expired');
    }
    const passwordHash = await argon2.hash(newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      this.prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      this.prisma.refreshToken.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit.record({ actorId: record.userId, action: 'auth.password_reset_completed', entityType: 'User', entityId: record.userId });
    return { ok: true };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
    if (!user || !(await argon2.verify(user.passwordHash, dto.currentPassword))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    const passwordHash = await argon2.hash(dto.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
      this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit.record({ actorId: userId, action: 'auth.password_changed', entityType: 'User', entityId: userId });
    return { ok: true };
  }

  async getCurrentUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        partner: { select: { id: true, status: true, createdAt: true } },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is unavailable');
    }

    const access = await this.permissions.getAccess(userId);
    return { ...user, roles: access.roles, permissions: access.permissions };
  }
}
