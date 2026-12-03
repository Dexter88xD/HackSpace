import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';

// Creates the Nest application, configures Swagger/OpenAPI documentation with the HackSpace API metadata
// and exposes it at /api/docs, enables global request validation with whitelist/forbidNonWhitelisted to reject
// unexpected fields, enables CORS for the frontend origin set in CORS_ORIGIN, and starts the server
// using the configured PORT or 3000 as the default.
async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');

  const config = new DocumentBuilder()
    .setTitle('HackSpace API')
    .setDescription('HackSpace backend API')
    .setVersion('1.0')
    .addCookieAuth(
      'accessToken',
      { type: 'apiKey', in: 'cookie' },
      'accessToken',
    )
    .addApiKey(
      { type: 'apiKey', in: 'header', name: 'X-API-Key' },
      'publicApiKey',
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);

  SwaggerModule.setup('api/docs', app, document);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableCors({
    origin: process.env.CORS_ORIGIN,
    credentials: true,
  });

  app.use(cookieParser());

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
