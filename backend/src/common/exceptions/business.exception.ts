import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode } from './error-codes.enum.js';

export class BusinessException extends HttpException {
  public readonly code: ErrorCode | number;

  constructor(
    code: ErrorCode | number,
    message: string,
    httpStatus: HttpStatus = HttpStatus.BAD_REQUEST,
  ) {
    super({ code, message }, httpStatus);
    this.code = code;
  }
}
