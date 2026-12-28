import "reflect-metadata";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { ECOSISTEMA_VERSION } from "@sami/contracts";
import { AppModule } from "./app.module";
import { DomainExceptionFilter } from "./infrastructure/http/domain-exception.filter";
import {
  authRateLimitMiddleware,
  securityHeadersAndHttpsMiddleware
} from "./infrastructure/http/security-and-rate-limit.middleware";

function cargarArchivoEnvLocal(): void {
  const candidatos = [
    resolve(process.cwd(), ".env"),
    resolve(__dirname, "..", ".env")
  ];
  for (const ruta of candidatos) {
    if (!existsSync(ruta)) continue;
    const contenido = readFileSync(ruta, "utf8");
    for (const lineaCruda of contenido.split(/\r?\n/)) {
      const linea = lineaCruda.trim();
      if (!linea || linea.startsWith("#")) continue;
      const idx = linea.indexOf("=");
      if (idx <= 0) continue;
      const clave = linea.slice(0, idx).trim();
      let valor = linea.slice(idx + 1).trim();
      if (
        (valor.startsWith('"') && valor.endsWith('"')) ||
        (valor.startsWith("'") && valor.endsWith("'"))
      ) {
        valor = valor.slice(1, -1);
      }
      if (process.env[clave] === undefined) {
        process.env[clave] = valor;
      }
    }
    break;
  }
}

cargarArchivoEnvLocal();

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(securityHeadersAndHttpsMiddleware);
  app.use(authRateLimitMiddleware);
  app.useBodyParser("json", { limit: "1mb" });
  app.useBodyParser("urlencoded", { extended: true, limit: "1mb" });
  const corsOriginRaw = process.env["CORS_ORIGIN"]?.trim();
  const corsOrigin: boolean | string | string[] = corsOriginRaw
    ? corsOriginRaw.includes(",")
      ? corsOriginRaw
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      : corsOriginRaw
    : true;

  app.enableCors({
    origin: corsOrigin,
    credentials: true
  });
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new DomainExceptionFilter());

  if (
    process.env["NODE_ENV"] !== "production" ||
    process.env["ENABLE_SWAGGER"] === "true"
  ) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle("SAMI API")
      .setDescription(
        "API del Software de Administración de Miembros para Iglesias (SAMI)"
      )
      .setVersion(ECOSISTEMA_VERSION)
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup("api/docs", app, document);
  }

  const port = Number(process.env["PORT"] ?? process.env["API_PORT"] ?? 3001);
  await app.listen(port, "0.0.0.0");
}

void bootstrap();
