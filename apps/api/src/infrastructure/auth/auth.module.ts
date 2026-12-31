import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import {
  AutenticarConGoogleUseCase,
  CompletarRegistroConCodigoUseCase,
  IGoogleTokenVerifier,
  INotificationStrategy,
  IPasswordHasher,
  ITokenService,
  IUsuarioRepository,
  LoginUseCase,
  ObtenerPerfilUsuarioUseCase,
  RegistrarUsuarioUseCase,
  SolicitarCodigoRegistroUseCase
} from "@sami/application";
import {
  ICodigoVerificacionRepository,
  IInvitacionIglesiaRepository,
  IPersonaRepository
} from "@sami/domain";
import { AuditoriaAlertasService } from "../audit/auditoria-alertas.service";
import { AuditoriaSistemaService } from "../audit/auditoria-sistema.service";
import { AdminNotificacionesService } from "../notifications/admin-notificaciones.service";
import { PushNotificationService } from "../notifications/push-notification.service";
import { SmtpEmailNotificationStrategy } from "../notifications/smtp-email-notification.strategy";
import { NOTIFICATION_STRATEGY } from "../persistence/persistence.tokens";
import {
  PrismaCodigoVerificacionRepository,
  PrismaIglesiaRepository,
  PrismaInvitacionIglesiaRepository
} from "../persistence/repositories/prisma-onboarding.repositories";
import { PrismaPersonaRepository } from "../persistence/repositories/prisma-persona.repository";
import { PrismaUsuarioRepository } from "../persistence/repositories/prisma-usuario.repository";
import { AuthController } from "./auth.controller";
import {
  CODIGO_VERIFICACION_REPOSITORY,
  GOOGLE_TOKEN_VERIFIER,
  IGLESIA_REPOSITORY,
  INVITACION_REPOSITORY,
  PASSWORD_HASHER,
  PERSONA_REPOSITORY,
  TOKEN_SERVICE,
  USUARIO_REPOSITORY
} from "./auth.tokens";
import { BcryptPasswordHasher } from "./bcrypt-password-hasher";
import { CampamentoAccesoGuard } from "./campamento-acceso.guard";
import { GoogleIdTokenVerifier } from "./google-id-token.verifier";
import { IglesiaActivaGuard } from "./iglesia-activa.guard";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { JwtStrategy } from "./jwt.strategy";
import { NestJwtTokenService } from "./nest-jwt-token.service";
import { PresenciaRegistryService } from "./presencia-registry.service";
import { RolesGuard } from "./roles.guard";
import { SuperAdminBootstrapService } from "./super-admin-bootstrap.service";
import { SuperAdminGuard } from "./super-admin.guard";
import { SsoTicketService } from "./sso-ticket.service";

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
    SuperAdminGuard,
    SuperAdminBootstrapService,
    IglesiaActivaGuard,
    CampamentoAccesoGuard,
    SsoTicketService,
    PresenciaRegistryService,
    AuditoriaAlertasService,
    AuditoriaSistemaService,
    SmtpEmailNotificationStrategy,
    PushNotificationService,
    AdminNotificacionesService,
    {
      provide: USUARIO_REPOSITORY,
      useClass: PrismaUsuarioRepository
    },
    {
      provide: PERSONA_REPOSITORY,
      useClass: PrismaPersonaRepository
    },
    {
      provide: IGLESIA_REPOSITORY,
      useClass: PrismaIglesiaRepository
    },
    {
      provide: INVITACION_REPOSITORY,
      useClass: PrismaInvitacionIglesiaRepository
    },
    {
      provide: CODIGO_VERIFICACION_REPOSITORY,
      useClass: PrismaCodigoVerificacionRepository
    },
    {
      provide: GOOGLE_TOKEN_VERIFIER,
      useClass: GoogleIdTokenVerifier
    },
    {
      provide: NOTIFICATION_STRATEGY,
      useClass: SmtpEmailNotificationStrategy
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
    },
    {
      provide: SolicitarCodigoRegistroUseCase,
      useFactory: (
        usuarioRepo: IUsuarioRepository,
        codigoRepo: ICodigoVerificacionRepository,
        hasher: IPasswordHasher,
        notification: INotificationStrategy
      ) =>
        new SolicitarCodigoRegistroUseCase(
          usuarioRepo,
          codigoRepo,
          hasher,
          notification
        ),
      inject: [
        USUARIO_REPOSITORY,
        CODIGO_VERIFICACION_REPOSITORY,
        PASSWORD_HASHER,
        NOTIFICATION_STRATEGY
      ]
    },
    {
      provide: CompletarRegistroConCodigoUseCase,
      useFactory: (
        usuarioRepo: IUsuarioRepository,
        codigoRepo: ICodigoVerificacionRepository,
        invRepo: IInvitacionIglesiaRepository,
        hasher: IPasswordHasher,
        tokenService: ITokenService
      ) =>
        new CompletarRegistroConCodigoUseCase(
          usuarioRepo,
          codigoRepo,
          invRepo,
          hasher,
          tokenService
        ),
      inject: [
        USUARIO_REPOSITORY,
        CODIGO_VERIFICACION_REPOSITORY,
        INVITACION_REPOSITORY,
        PASSWORD_HASHER,
        TOKEN_SERVICE
      ]
    },
    {
      provide: AutenticarConGoogleUseCase,
      useFactory: (
        verifier: IGoogleTokenVerifier,
        usuarioRepo: IUsuarioRepository,
        invRepo: IInvitacionIglesiaRepository,
        tokenService: ITokenService
      ) =>
        new AutenticarConGoogleUseCase(
          verifier,
          usuarioRepo,
          invRepo,
          tokenService
        ),
      inject: [
        GOOGLE_TOKEN_VERIFIER,
        USUARIO_REPOSITORY,
        INVITACION_REPOSITORY,
        TOKEN_SERVICE
      ]
    }
  ],
  exports: [
    JwtAuthGuard,
    RolesGuard,
    SuperAdminGuard,
    SuperAdminBootstrapService,
    IglesiaActivaGuard,
    CampamentoAccesoGuard,
    SsoTicketService,
    PresenciaRegistryService,
    USUARIO_REPOSITORY,
    PERSONA_REPOSITORY,
    IGLESIA_REPOSITORY,
    INVITACION_REPOSITORY,
    CODIGO_VERIFICACION_REPOSITORY,
    GOOGLE_TOKEN_VERIFIER,
    PASSWORD_HASHER,
    TOKEN_SERVICE,
    NOTIFICATION_STRATEGY,
    SmtpEmailNotificationStrategy,
    PushNotificationService,
    AdminNotificacionesService,
    AuditoriaAlertasService,
    AuditoriaSistemaService
  ]
})
export class AuthModule {}
