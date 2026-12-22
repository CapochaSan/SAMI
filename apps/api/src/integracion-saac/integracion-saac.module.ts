import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PrismaModule } from "../infrastructure/prisma/prisma.module";
import { IntegracionSaacController } from "./integracion-saac.controller";
import { IntegracionSaacGuard } from "./integracion-saac.guard";
import { IntegracionSaacService } from "./integracion-saac.service";

@Module({
  imports: [PrismaModule, JwtModule.register({})],
  controllers: [IntegracionSaacController],
  providers: [IntegracionSaacService, IntegracionSaacGuard],
  exports: [IntegracionSaacService]
})
export class IntegracionSaacModule {}
