import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { GlobalHttpExceptionFilter } from '@workspace/common';
import { AppLoggerService } from '@workspace/logger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new AppLoggerService('COMMUNICATION-SERVICE');
  app.useLogger(logger);
  app.useGlobalFilters(new GlobalHttpExceptionFilter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const port = Number(process.env.COMMUNICATION_SERVICE_PORT || 3003);
  await app.listen(port);
  logger.log(`communication-service listening on port ${port}`);
}
bootstrap();
