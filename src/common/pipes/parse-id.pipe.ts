import { BadRequestException, ParseIntPipe } from '@nestjs/common';

export const parseIdPipe = new ParseIntPipe({
  exceptionFactory: () => new BadRequestException('ID không hợp lệ'),
});
