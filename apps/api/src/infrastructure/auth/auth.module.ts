import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import {
  IPasswordHasher,
  ITokenService,
  IUsuarioRepository,
  LoginUseCase,
  ObtenerPerfilUsuarioUseCase,
  RegistrarUsuarioUseCase
} from "@sami/application";
import { IPersonaRepository } from "@sami/domain";
import { AuthController } from "./auth.controller";
import {
  PASSWORD_HASHER,
  PERSONA_REPOSITORY,
  TOKEN_SERVICE,
  USUARIO_REPOSITORY
} from "./auth.tokens";
import { BcryptPasswordHasher } from "./bcrypt-password-hasher";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { JwtStrategy } from "./jwt.strategy";
import { NestJwtTokenService } from "./nest-jwt-token.service";
import { PrismaPersonaRepository } from "../persistence/repositories/prisma-persona.repository";
import { PrismaUsuarioRepository } from "../persistence/repositories/prisma-usuario.repository";
import { RolesGuard } from "./roles.guard";

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: "jwt" }),
    JwtModule.register({})
  ],
  controllers: [AuthController],
  providers: [
    JwtStrategy,
    JwtAuthGuard,
    RolesGuard,
    {
      provide: USUARIO_REPOSITORY,
      useClass: PrismaUsuarioRepository
    },
    {
      provide: PERSONA_REPOSITORY,
      useClass: PrismaPersonaRepository
    },
    {
      provide: PASSWORD_HASHER,
      useClass: BcryptPasswordHasher
    },
    {
      provide: TOKEN_SERVICE,
      useClass: NestJwtTokenService
    },
    {
      provide: LoginUseCase,
      useFactory: (
        usuarioRepo: IUsuarioRepository,
        hasher: IPasswordHasher,
        tokenService: ITokenService
      ) => new LoginUseCase(usuarioRepo, hasher, tokenService),
      inject: [USUARIO_REPOSITORY, PASSWORD_HASHER, TOKEN_SERVICE]
    },
    {
      provide: RegistrarUsuarioUseCase,
      useFactory: (
        usuarioRepo: IUsuarioRepository,
        personaRepo: IPersonaRepository,
        hasher: IPasswordHasher
      ) => new RegistrarUsuarioUseCase(usuarioRepo, personaRepo, hasher),
      inject: [USUARIO_REPOSITORY, PERSONA_REPOSITORY, PASSWORD_HASHER]
    },
    {
      provide: ObtenerPerfilUsuarioUseCase,
      useFactory: (usuarioRepo: IUsuarioRepository) =>
        new ObtenerPerfilUsuarioUseCase(usuarioRepo),
      inject: [USUARIO_REPOSITORY]
    }
  ],
  exports: [JwtAuthGuard, RolesGuard, USUARIO_REPOSITORY, PERSONA_REPOSITORY]
})
export class AuthModule {}
