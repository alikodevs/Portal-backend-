import { Global, Injectable, LoggerService, MiddlewareConsumer, Module, NestMiddleware, NestModule } from '@nestjs/common';
import * as winston from 'winston';
import { tenantContext } from '@workspace/database';

@Injectable()
export class AppLoggerService implements LoggerService {
  private readonly logger: winston.Logger;

  constructor(private readonly contextName = 'SERAWITLAW') {
    this.logger = winston.createLogger({
      level: process.env.LOG_LEVEL || 'info',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json(),
      ),
      transports: [new winston.transports.Console()],
    });
  }

  private enrich(context?: string) {
    const store = tenantContext.getStore();
    return {
      service: this.contextName,
      context: context || this.contextName,
      tenantId: store?.tenantId,
      correlationId: store?.correlationId,
    };
  }

  log(message: any, context?: string) {
    this.logger.info(message, this.enrich(context));
  }
  error(message: any, trace?: string, context?: string) {
    this.logger.error(message, { ...this.enrich(context), trace });
  }
  warn(message: any, context?: string) {
    this.logger.warn(message, this.enrich(context));
  }
  debug(message: any, context?: string) {
    this.logger.debug(message, this.enrich(context));
  }
}

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: any, res: any, next: () => void) {
    const correlationId =
      (req.headers['x-correlation-id'] as string) ||
      `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    // Correlation middleware runs before authentication. Bind tenant scope only after verification.
    const tenantId = '';

    req.headers['x-correlation-id'] = correlationId;
    res.setHeader('X-Correlation-ID', correlationId);

    tenantContext.run({ tenantId, correlationId }, () => next());
  }
}

@Global()
@Module({
  providers: [{ provide: AppLoggerService, useFactory: () => new AppLoggerService() }],
  exports: [AppLoggerService],
})
export class AppLoggerModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*');
  }
}
