import { Module } from "@nestjs/common";
import {
  AsignarAMinisterioUseCase,
  CompartirNotaPastoralUseCase,
  ConsultarNotasConfidencialesPersonaUseCase,
  CrearNotaPastoralConfidencialUseCase,
  ICipherService,
  IUnitOfWork,
  ListarBandejaSeguimientoUseCase,
  ObtenerResumenDashboardUseCase,
  PromoverAMiembroUseCase,
  RegistrarContactoOperativoUseCase,
  RegistrarVisitanteUseCase,
  RevocarAccesoNotaPastoralUseCase
} from "@sami/application";
import { AuthModule } from "../infrastructure/auth/auth.module";
import {
  CIPHER_SERVICE,
  MINISTERIO_REPOSITORY,
  NOTA_PASTORAL_REPOSITORY,
  SEGUIMIENTO_REPOSITORY,
  UNIT_OF_WORK
} from "../infrastructure/persistence/persistence.tokens";
import { PrismaMinisterioRepository } from "../infrastructure/persistence/repositories/prisma-ministerio.repository";
import { PrismaNotaPastoralRepository } from "../infrastructure/persistence/repositories/prisma-nota-pastoral.repository";
import { PrismaSeguimientoRepository } from "../infrastructure/persistence/repositories/prisma-seguimiento.repository";
import { PrismaUnitOfWork } from "../infrastructure/persistence/repositories/prisma-unit-of-work";
import { Aes256GcmCipherService } from "../infrastructure/security/aes-256-gcm-cipher.service";
import { DashboardController } from "./dashboard.controller";
import { MinisteriosController } from "./ministerios.controller";
import { NotasConfidencialesController } from "./notas-confidenciales.controller";
import { PersonasController } from "./personas.controller";
import { SeguimientosController } from "./seguimientos.controller";

@Module({
  imports: [AuthModule],
  controllers: [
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
      provide: ObtenerResumenDashboardUseCase,
      useFactory: (uow: IUnitOfWork) =>
        new ObtenerResumenDashboardUseCase(uow),
      inject: [UNIT_OF_WORK]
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
    }
  ]
})
export class PastoralModule {}
