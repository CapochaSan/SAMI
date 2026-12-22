import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { AppController } from "./app.controller";
import { AuthModule } from "./infrastructure/auth/auth.module";
import { IntegracionSaacModule } from "./integracion-saac/integracion-saac.module";
import { PrismaModule } from "./infrastructure/prisma/prisma.module";
import { PastoralModule } from "./presentation/pastoral.module";

@Module({
  imports: [
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    PastoralModule,
    IntegracionSaacModule
  ],
  controllers: [AppController]
})
export class AppModule {}
