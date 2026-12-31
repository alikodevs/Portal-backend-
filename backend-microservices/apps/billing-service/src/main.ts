import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { GlobalHttpExceptionFilter } from '@workspace/common';
import { AppLoggerService } from '@workspace/logger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const logger = new AppLoggerService('BILLING-SERVICE');
  app.enableShutdownHooks();
  app.useLogger(logger);
  app.useGlobalFilters(new GlobalHttpExceptionFilter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const port = Number(process.env.BILLING_SERVICE_PORT || 3004);
  await app.listen(port);
  logger.log(`billing-service listening on port ${port}`);
}
bootstrap();
