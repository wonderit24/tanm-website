import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import { RateLimit } from '../common/rate-limit.guard.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { ChangePasswordDto, ForgotPasswordDto, ResetPasswordDto } from './dto/password.dto.js';

interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
    email: string;
  };
}

export const REFRESH_COOKIE = 'tanm_rt';

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0 && part.slice(0, idx).trim() === name) {
      try { return decodeURIComponent(part.slice(idx + 1).trim()); } catch { return undefined; }
    }
  }
  return undefined;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.get<string>('NODE_ENV') === 'production',
      path: '/',
      maxAge: this.authService.refreshTtlMs,
    };
  }

  /** Blocks cross-site cookie-authenticated requests: if an Origin header is sent it must be ours. */
  private assertSameOrigin(req: Request) {
    const origin = req.headers.origin;
    const allowed = this.config.get<string>('WEB_APP_URL') ?? 'http://localhost:3000';
    if (origin && origin !== allowed) throw new ForbiddenException('Cross-origin request blocked');
  }

  @Post('register')
  @RateLimit(10, 60)
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(200)
  @RateLimit(10, 60)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto);
    const refresh = await this.authService.createRefreshToken(result.user.id, req.headers['user-agent']);
    res.cookie(REFRESH_COOKIE, refresh, this.cookieOptions());
    return result;
  }

  @Post('refresh')
  @HttpCode(200)
  @RateLimit(30, 60)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.assertSameOrigin(req);
    const token = readCookie(req, REFRESH_COOKIE);
    if (!token) throw new UnauthorizedException('No session');
    try {
      const { accessToken, refreshToken } = await this.authService.rotateRefreshToken(token, req.headers['user-agent']);
      res.cookie(REFRESH_COOKIE, refreshToken, this.cookieOptions());
      return { accessToken };
    } catch (error) {
      res.clearCookie(REFRESH_COOKIE, { path: '/' });
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.assertSameOrigin(req);
    await this.authService.revokeRefreshToken(readCookie(req, REFRESH_COOKIE));
    res.clearCookie(REFRESH_COOKIE, { path: '/' });
    return { ok: true };
  }

  @Post('forgot-password')
  @HttpCode(200)
  @RateLimit(5, 60)
  forgot(@Body() dto: ForgotPasswordDto) {
    return this.authService.requestPasswordReset(dto.email);
  }

  @Post('reset-password')
  @HttpCode(200)
  @RateLimit(10, 60)
  reset(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto.token, dto.password);
  }

  @Post('change-password')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @RateLimit(10, 60)
  change(@Req() request: AuthenticatedRequest, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(request.user.userId, dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() request: AuthenticatedRequest) {
    return this.authService.getCurrentUser(request.user.userId);
  }
}
