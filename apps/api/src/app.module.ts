import { Module } from "@nestjs/common";
import { AppController } from "./app.controller";
import { AuthModule } from "./infrastructure/auth/auth.module";
import { PrismaModule } from "./infrastructure/prisma/prisma.module";
import { PastoralModule } from "./presentation/pastoral.module";

@Module({
  imports: [PrismaModule, AuthModule, PastoralModule],
  controllers: [AppController]
})
export class AppModule {}
