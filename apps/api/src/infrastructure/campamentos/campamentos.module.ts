import { Module } from "@nestjs/common";
import {
  ClonarEstructuraCampamentoUseCase,
  EquipoInvitacionesCampamentoUseCases,
  FinanzasCampamentoUseCases,
  GestionCampamentosUseCases,
  ICampamentoMapaStoragePort,
  ICampamentosAuditoriaPort,
  ICampamentosBackendUnitOfWork,
  InscripcionesCampamentoUseCases,
  IPasswordHasher,
  ITokenService,
  LogisticaCronogramaUseCases,
  MapaPredioCampamentoUseCases,
  ReportesCampamentoUseCases
} from "@sami/application";
import { AuthModule } from "../auth/auth.module";
import { PASSWORD_HASHER, TOKEN_SERVICE } from "../auth/auth.tokens";
import { CampamentoMapaStorageAdapter } from "./campamento-mapa-storage.adapter";
import { CampamentosAuditoriaAdapter } from "./campamentos-auditoria.adapter";
import {
  CAMPAMENTO_MAPA_STORAGE,
  CAMPAMENTOS_AUDITORIA,
  CAMPAMENTOS_UOW
} from "./campamentos.tokens";
import { PrismaCampamentosUnitOfWork } from "./prisma-campamentos-unit-of-work";
import { CampamentosFinanzasController } from "../../presentation/campamentos/campamentos-finanzas.controller";
import { CampamentosInscripcionesController } from "../../presentation/campamentos/campamentos-inscripciones.controller";
import { CampamentosInvitacionesPublicasController } from "../../presentation/campamentos/campamentos-invitaciones-publicas.controller";
import { CampamentosLogisticaCronogramaController } from "../../presentation/campamentos/campamentos-logistica-cronograma.controller";
import { CampamentosMapaLocalController } from "../../presentation/campamentos/campamentos-mapa-local.controller";
import { CampamentosMapaController } from "../../presentation/campamentos/campamentos-mapa.controller";
import { CampamentosReportesController } from "../../presentation/campamentos/campamentos-reportes.controller";
import { CampamentosController } from "../../presentation/campamentos/campamentos.controller";

/**
 * Módulo NestJS del Bounded Context `campamentos` (SAMI v2.0.0 — Variante C.1).
 *
 * IMPORTANTE:
 *  - `CampamentosInvitacionesPublicasController` y `CampamentosMapaLocalController`
 *    se registran ANTES de `CampamentosController` para que `/invitaciones/:token` y
 *    `/mapa-local/...` no sean capturados por `/campamentos/:campamentoId`.
 *  - Aislamiento absoluto RN-06: no importa repositorios ni servicios de consejería confidencial.
 */
@Module({
  imports: [AuthModule],
  controllers: [
    CampamentosInvitacionesPublicasController,
    CampamentosMapaLocalController,
    CampamentosController,
    CampamentosMapaController,
    CampamentosInscripcionesController,
    CampamentosFinanzasController,
    CampamentosLogisticaCronogramaController,
    CampamentosReportesController
  ],
  providers: [
    {
      provide: CAMPAMENTOS_UOW,
      useClass: PrismaCampamentosUnitOfWork
    },
    {
      provide: CAMPAMENTOS_AUDITORIA,
      useClass: CampamentosAuditoriaAdapter
    },
    {
      provide: CAMPAMENTO_MAPA_STORAGE,
      useClass: CampamentoMapaStorageAdapter
    },
    {
      provide: GestionCampamentosUseCases,
      useFactory: (
        uow: ICampamentosBackendUnitOfWork,
        auditoria: ICampamentosAuditoriaPort
      ) => new GestionCampamentosUseCases(uow, auditoria),
      inject: [CAMPAMENTOS_UOW, CAMPAMENTOS_AUDITORIA]
    },
    {
      provide: MapaPredioCampamentoUseCases,
      useFactory: (
        uow: ICampamentosBackendUnitOfWork,
        storage: ICampamentoMapaStoragePort,
        auditoria: ICampamentosAuditoriaPort
      ) => new MapaPredioCampamentoUseCases(uow, storage, auditoria),
      inject: [CAMPAMENTOS_UOW, CAMPAMENTO_MAPA_STORAGE, CAMPAMENTOS_AUDITORIA]
    },
    {
      provide: ClonarEstructuraCampamentoUseCase,
      useFactory: (
        uow: ICampamentosBackendUnitOfWork,
        storage: ICampamentoMapaStoragePort,
        auditoria: ICampamentosAuditoriaPort
      ) => new ClonarEstructuraCampamentoUseCase(uow, storage, auditoria),
      inject: [CAMPAMENTOS_UOW, CAMPAMENTO_MAPA_STORAGE, CAMPAMENTOS_AUDITORIA]
    },
    {
      provide: EquipoInvitacionesCampamentoUseCases,
      useFactory: (
        uow: ICampamentosBackendUnitOfWork,
        hasher: IPasswordHasher,
        tokenService: ITokenService,
        auditoria: ICampamentosAuditoriaPort
      ) =>
        new EquipoInvitacionesCampamentoUseCases(
          uow,
          hasher,
          tokenService,
          auditoria
        ),
      inject: [
        CAMPAMENTOS_UOW,
        PASSWORD_HASHER,
        TOKEN_SERVICE,
        CAMPAMENTOS_AUDITORIA
      ]
    },
    {
      provide: InscripcionesCampamentoUseCases,
      useFactory: (
        uow: ICampamentosBackendUnitOfWork,
        auditoria: ICampamentosAuditoriaPort
      ) => new InscripcionesCampamentoUseCases(uow, auditoria),
      inject: [CAMPAMENTOS_UOW, CAMPAMENTOS_AUDITORIA]
    },
    {
      provide: FinanzasCampamentoUseCases,
      useFactory: (
        uow: ICampamentosBackendUnitOfWork,
        auditoria: ICampamentosAuditoriaPort
      ) => new FinanzasCampamentoUseCases(uow, auditoria),
      inject: [CAMPAMENTOS_UOW, CAMPAMENTOS_AUDITORIA]
    },
    {
      provide: LogisticaCronogramaUseCases,
      useFactory: (uow: ICampamentosBackendUnitOfWork) =>
        new LogisticaCronogramaUseCases(uow),
      inject: [CAMPAMENTOS_UOW]
    },
    {
      provide: ReportesCampamentoUseCases,
      useFactory: (
        uow: ICampamentosBackendUnitOfWork,
        finanzas: FinanzasCampamentoUseCases
      ) => new ReportesCampamentoUseCases(uow, finanzas),
      inject: [CAMPAMENTOS_UOW, FinanzasCampamentoUseCases]
    }
  ],
  exports: [
    GestionCampamentosUseCases,
    FinanzasCampamentoUseCases,
    ReportesCampamentoUseCases
  ]
})
export class CampamentosModule {}
