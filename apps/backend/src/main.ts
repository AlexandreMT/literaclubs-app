import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './shared/errors/api-exception.filter';
import { applyApiPrefix } from './shared/http/api-prefix.config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  const port = Number(process.env.PORT ?? 4000);
  app.useGlobalFilters(new ApiExceptionFilter());
  applyApiPrefix(app);
  const swaggerConfig = new DocumentBuilder()
    .setTitle('LiteraClubs API')
    .addBearerAuth()
    .build();
  SwaggerModule.setup(
    'docs',
    app,
    SwaggerModule.createDocument(app, swaggerConfig),
  );

  // SIGTERM/SIGINT run onModuleDestroy, so the job queue drains the job in flight before exit.
  app.enableShutdownHooks();
  await app.listen(port);
}
void bootstrap();
