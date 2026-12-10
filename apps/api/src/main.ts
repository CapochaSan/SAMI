import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";
import { DomainExceptionFilter } from "./infrastructure/http/domain-exception.filter";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: process.env["CORS_ORIGIN"] ?? true,
    credentials: true
  });
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new DomainExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle("SAMI API")
    .setDescription(
      "API del Software de Administración de Miembros para Iglesias (SAMI)"
    )
    .setVersion("1.0")
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("api/docs", app, document);

  const port = Number(process.env["API_PORT"] ?? 3001);
  await app.listen(port);
}

void bootstrap();
