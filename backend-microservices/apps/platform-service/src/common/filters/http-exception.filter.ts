import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client/platform';
import { ZodError } from 'zod';

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();
    if (exception instanceof ZodError) {
      return response
        .status(400)
        .json({ message: exception.issues[0]?.message, details: exception.flatten().fieldErrors });
    }
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2025') return response.status(404).json({ message: 'Record not found.' });
      if (exception.code === 'P2002')
        return response.status(409).json({ message: 'A record with these details already exists.' });
      if (exception.code === 'P2003')
        return response.status(409).json({ message: 'Check linked records before continuing.' });
      if (exception.code === 'P2023')
        return response.status(400).json({ message: 'Invalid record identifier.' });
      if (exception.code === 'P2034')
        return response.status(409).json({ message: 'Another update was made. Refresh and try again.' });
    }

    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const path = request?.route?.path;
    if (status >= 500) {
      // Route templates omit invitation tokens, query parameters and user identifiers.
      const kind = exception instanceof Error ? exception.constructor.name : 'UnknownError';
      this.logger.error(`${request?.method} ${path ?? 'unmatched'} returned ${status} (${kind})`);
    }
    const exceptionResponse = exception instanceof HttpException ? exception.getResponse() : null;
    const message =
      typeof exceptionResponse === 'object' && exceptionResponse !== null && 'message' in exceptionResponse
        ? (exceptionResponse as any).message
        : 'Internal server error';

    response.status(status).json({
      success: false,
      statusCode: status,
      message,
      path,
      timestamp: new Date().toISOString(),
    });
  }
}
