import { HttpStatus, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { BusinessException } from '../exceptions/business.exception.js';
import { ErrorCode } from '../exceptions/error-codes.enum.js';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  override handleRequest<TUser = unknown>(
    err: unknown,
    user: TUser,
  ): TUser {
    if (err instanceof BusinessException) {
      throw err;
    }

    if (err || !user) {
      throw new BusinessException(
        ErrorCode.UNAUTHORIZED,
        'Yêu cầu xác thực hoặc token không hợp lệ',
        HttpStatus.UNAUTHORIZED,
      );
    }

    return user;
  }
}
