import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { AppController } from "./app.controller";
import { AuthModule } from "./infrastructure/auth/auth.module";
import { PrismaModule } from "./infrastructure/prisma/prisma.module";
import { PastoralModule } from "./presentation/pastoral.module";

@Module({
  imports: [ScheduleModule.forRoot(), PrismaModule, AuthModule, PastoralModule],
  controllers: [AppController]
})
export class AppModule {}
