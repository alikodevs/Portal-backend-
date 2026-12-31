import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  if (!process.env.JWT_PLATFORM_SECRET || process.env.JWT_PLATFORM_SECRET.length < 32 ||
      process.env.JWT_PLATFORM_SECRET === process.env.JWT_SECRET)
    throw new Error('Configure an independent JWT_PLATFORM_SECRET of at least 32 characters');
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const logger = new Logger('PLATFORM-SERVICE');

  app.use(helmet());
  app.enableCors({ origin: process.env.FRONTEND_URL || false, credentials: true });
  app.useGlobalFilters(new GlobalHttpExceptionFilter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const swaggerConfig = new DocumentBuilder()
    .setTitle('SerawitLaw Subscription & Affiliation Control Plane')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));

  const port = Number(process.env.PORT || 4000);
  await app.listen(port);
  logger.log(`platform-service listening on port ${port}`);
}
bootstrap();
