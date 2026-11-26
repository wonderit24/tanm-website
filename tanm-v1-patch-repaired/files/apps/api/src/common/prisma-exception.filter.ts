import { ArgumentsHost, Catch, ConflictException, ExceptionFilter, HttpException, NotFoundException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';

/**
 * Maps well-known Prisma errors to clean HTTP responses (instead of a generic 500 that leaks nothing but helps no one):
 *   P2002 unique constraint -> 409, P2025 record not found -> 404, P2003 foreign key -> 409.
 * Anything else falls through to Nest's default handling.
 */
@Catch()
export class PrismaExceptionFilter extends BaseExceptionFilter implements ExceptionFilter {
  override catch(exception: unknown, host: ArgumentsHost) {
    if (!(exception instanceof HttpException)) {
      const code = (exception as { code?: string } | null)?.code;
      if (code === 'P2002') return super.catch(new ConflictException('That value already exists'), host);
      if (code === 'P2025') return super.catch(new NotFoundException('The requested record was not found'), host);
      if (code === 'P2003') return super.catch(new ConflictException('This item is referenced by other records'), host);
    }
    return super.catch(exception, host);
  }
}
