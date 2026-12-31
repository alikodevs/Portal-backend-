import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { mountServiceProxies } from './proxy';
import helmet from 'helmet';
import { CacheService } from '@workspace/cache';
import { GlobalHttpExceptionFilter } from '@workspace/common';
import { AppLoggerService } from '@workspace/logger';
import { AppModule } from './app.module';
import { createSubscriptionMiddleware } from './middleware/subscription-status.middleware';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  (app as any).set('trust proxy', 1);
  const logger = new AppLoggerService('API-GATEWAY');
  app.useLogger(logger);

  app.use(helmet());
  app.enableCors({ origin: (process.env.FRONTEND_URL || 'http://localhost:8080,http://127.0.0.1:8080,http://127.0.0.1:5173').split(','), credentials: true });
  app.use(createSubscriptionMiddleware(app.get(CacheService), app.get(JwtService)));

  mountServiceProxies(app);

  app.useGlobalFilters(new GlobalHttpExceptionFilter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const swaggerConfig = new DocumentBuilder()
    .setTitle('SerawitLaw Microservices API Gateway')
    .setDescription(
      'Unified API Gateway for user-service, practice-service, communication-service, and billing-service',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = Number(process.env.GATEWAY_PORT || 3000);
  await app.listen(port);
  logger.log(`api-gateway listening on port ${port}`);
}
bootstrap();
