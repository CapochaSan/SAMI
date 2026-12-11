import { Module } from "@nestjs/common";
import {
  AsignarAMinisterioUseCase,
  BuscarGlobalUseCase,
  CompartirNotaPastoralUseCase,
  ConsultarAuditoriaNotaConfidencialUseCase,
  ConsultarNotasConfidencialesPersonaUseCase,
  CrearNotaPastoralConfidencialUseCase,
  ICipherService,
  INotificationStrategy,
  IUnitOfWork,
  ListarBandejaSeguimientoUseCase,
  ListarNotasConfidencialesUsuarioUseCase,
  ObtenerResumenDashboardUseCase,
  ProcesarRecordatoriosCumpleanosUseCase,
  PromoverAMiembroUseCase,
  RegistrarContactoOperativoUseCase,
  RegistrarVisitanteUseCase,
  RevocarAccesoNotaPastoralUseCase
} from "@sami/application";
import { IMinisterioRepository, IPersonaRepository } from "@sami/domain";
import { AuthModule } from "../infrastructure/auth/auth.module";
import { PERSONA_REPOSITORY } from "../infrastructure/auth/auth.tokens";
import { CumpleanosDailyCron } from "../infrastructure/notifications/cumpleanos-daily.cron";
import { SmtpEmailNotificationStrategy } from "../infrastructure/notifications/smtp-email-notification.strategy";
import {
  CIPHER_SERVICE,
  MINISTERIO_REPOSITORY,
  NOTA_PASTORAL_REPOSITORY,
  NOTIFICATION_STRATEGY,
  SEGUIMIENTO_REPOSITORY,
  UNIT_OF_WORK
} from "../infrastructure/persistence/persistence.tokens";
import { PrismaMinisterioRepository } from "../infrastructure/persistence/repositories/prisma-ministerio.repository";
import { PrismaNotaPastoralRepository } from "../infrastructure/persistence/repositories/prisma-nota-pastoral.repository";
import { PrismaSeguimientoRepository } from "../infrastructure/persistence/repositories/prisma-seguimiento.repository";
import { PrismaUnitOfWork } from "../infrastructure/persistence/repositories/prisma-unit-of-work";
import { Aes256GcmCipherService } from "../infrastructure/security/aes-256-gcm-cipher.service";
import { BusquedaController } from "./busqueda.controller";
import { DashboardController } from "./dashboard.controller";
import { MinisteriosController } from "./ministerios.controller";
import { NotasConfidencialesController } from "./notas-confidenciales.controller";
import { PersonasController } from "./personas.controller";
import { SeguimientosController } from "./seguimientos.controller";

@Module({
  imports: [AuthModule],
  controllers: [
    BusquedaController,
    DashboardController,
    PersonasController,
    MinisteriosController,
    SeguimientosController,
    NotasConfidencialesController
  ],
  providers: [
    {
      provide: UNIT_OF_WORK,
      useClass: PrismaUnitOfWork
    },
    {
      provide: CIPHER_SERVICE,
      useClass: Aes256GcmCipherService
    },
    {
      provide: NOTIFICATION_STRATEGY,
      useClass: SmtpEmailNotificationStrategy
    },
    CumpleanosDailyCron,
    {
      provide: MINISTERIO_REPOSITORY,
      useClass: PrismaMinisterioRepository
    },
    {
      provide: SEGUIMIENTO_REPOSITORY,
      useClass: PrismaSeguimientoRepository
    },
    {
      provide: NOTA_PASTORAL_REPOSITORY,
      useClass: PrismaNotaPastoralRepository
    },
    {
      provide: BuscarGlobalUseCase,
      useFactory: (
        personaRepository: IPersonaRepository,
        ministerioRepository: IMinisterioRepository
      ) => new BuscarGlobalUseCase(personaRepository, ministerioRepository),
      inject: [PERSONA_REPOSITORY, MINISTERIO_REPOSITORY]
    },
    {
      provide: ObtenerResumenDashboardUseCase,
      useFactory: (uow: IUnitOfWork) =>
        new ObtenerResumenDashboardUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: ProcesarRecordatoriosCumpleanosUseCase,
      useFactory: (
        uow: IUnitOfWork,
        notificationStrategy: INotificationStrategy
      ) => new ProcesarRecordatoriosCumpleanosUseCase(uow, notificationStrategy),
      inject: [UNIT_OF_WORK, NOTIFICATION_STRATEGY]
    },
    {
      provide: RegistrarVisitanteUseCase,
      useFactory: (uow: IUnitOfWork) => new RegistrarVisitanteUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: PromoverAMiembroUseCase,
      useFactory: (uow: IUnitOfWork) => new PromoverAMiembroUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: AsignarAMinisterioUseCase,
      useFactory: (uow: IUnitOfWork) => new AsignarAMinisterioUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: ListarBandejaSeguimientoUseCase,
      useFactory: (uow: IUnitOfWork) =>
        new ListarBandejaSeguimientoUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: RegistrarContactoOperativoUseCase,
      useFactory: (uow: IUnitOfWork) =>
        new RegistrarContactoOperativoUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: CrearNotaPastoralConfidencialUseCase,
      useFactory: (uow: IUnitOfWork, cipher: ICipherService) =>
        new CrearNotaPastoralConfidencialUseCase(uow, cipher),
      inject: [UNIT_OF_WORK, CIPHER_SERVICE]
    },
    {
      provide: CompartirNotaPastoralUseCase,
      useFactory: (uow: IUnitOfWork) => new CompartirNotaPastoralUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: RevocarAccesoNotaPastoralUseCase,
      useFactory: (uow: IUnitOfWork) =>
        new RevocarAccesoNotaPastoralUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: ConsultarNotasConfidencialesPersonaUseCase,
      useFactory: (uow: IUnitOfWork, cipher: ICipherService) =>
        new ConsultarNotasConfidencialesPersonaUseCase(uow, cipher),
      inject: [UNIT_OF_WORK, CIPHER_SERVICE]
    },
    {
      provide: ListarNotasConfidencialesUsuarioUseCase,
      useFactory: (uow: IUnitOfWork, cipher: ICipherService) =>
        new ListarNotasConfidencialesUsuarioUseCase(uow, cipher),
      inject: [UNIT_OF_WORK, CIPHER_SERVICE]
    },
    {
      provide: ConsultarAuditoriaNotaConfidencialUseCase,
      useFactory: (uow: IUnitOfWork) =>
        new ConsultarAuditoriaNotaConfidencialUseCase(uow),
      inject: [UNIT_OF_WORK]
    }
  ]
})
export class PastoralModule {}
