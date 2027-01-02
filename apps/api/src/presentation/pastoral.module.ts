import { Module } from "@nestjs/common";
import {
  AceptarConfidencialidadCompartidaUseCase,
  AceptarInvitacionUseCase,
  ActualizarDatosPersonaUseCase,
  ActualizarDisciplinaPersonaUseCase,
  AdministrarUsuarioUseCase,
  ArchivarNotasConfidencialesUseCase,
  AsignarAMinisterioUseCase,
  AsignarIntegrantesMasivoUseCase,
  AvanzarEtapaPersonaUseCase,
  BuscarGlobalUseCase,
  CambiarEstadoPersonaUseCase,
  CompartirLoteNotasConfidencialesUseCase,
  CompartirNotaPastoralUseCase,
  ConsultarAuditoriaNotaConfidencialUseCase,
  ConsultarNotasConfidencialesPersonaUseCase,
  CrearNotaPastoralConfidencialUseCase,
  DesasignarDeMinisterioUseCase,
  EditarNotaPastoralConfidencialUseCase,
  EliminarNotaPastoralConfidencialUseCase,
  EliminarPersonaPorErrorUseCase,
  ExportarReporteUseCase,
  GestionarGrupoFamiliarUseCase,
  ICipherService,
  IServicioCelulaGateway,
  ImportarPersonasLoteUseCase,
  InicializarNuevaIglesiaUseCase,
  INotificationStrategy,
  InvitarUsuarioAIglesiaUseCase,
  IPasswordHasher,
  IReporteFormatter,
  ITokenService,
  IUnitOfWork,
  IUsuarioRepository,
  ListarBandejaSeguimientoUseCase,
  ListarNotasConfidencialesUsuarioUseCase,
  ObtenerDetalleMinisterioUseCase,
  ObtenerReportesCongregacionalesUseCase,
  ObtenerResumenDashboardUseCase,
  ProcesarRecordatoriosCumpleanosUseCase,
  PromoverAMiembroUseCase,
  RegistrarContactoOperativoUseCase,
  RegistrarMiembroDirectoUseCase,
  RegistrarVisitanteUseCase,
  RevocarAccesoNotaPastoralUseCase,
  RevocarInvitacionUseCase,
  RevocarReglaComparticionUseCase
} from "@sami/application";
import {
  IIglesiaRepository,
  IInvitacionIglesiaRepository,
  IMinisterioRepository,
  IPersonaRepository
} from "@sami/domain";
import { AuthModule } from "../infrastructure/auth/auth.module";
import {
  IGLESIA_REPOSITORY,
  INVITACION_REPOSITORY,
  PASSWORD_HASHER,
  PERSONA_REPOSITORY,
  TOKEN_SERVICE,
  USUARIO_REPOSITORY
} from "../infrastructure/auth/auth.tokens";
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { SuscripcionesSeguimientoService } from "../infrastructure/auth/suscripciones-seguimiento.service";
import { AgendaService } from "../infrastructure/agenda/agenda.service";
import { PlantillasTurnosService } from "../infrastructure/agenda/plantillas-turnos.service";
import { TurnosReunionService } from "../infrastructure/agenda/turnos-reunion.service";
import { AlertasAusenciasService } from "../infrastructure/acompanamiento/alertas-ausencias.service";
import { ProcesosPastoralesService } from "../infrastructure/consejeria/procesos-pastorales.service";
import { CelulaAsistenciaRecordatorioService } from "../infrastructure/notifications/celula-asistencia-recordatorio.service";
import { CumpleanosDailyCron } from "../infrastructure/notifications/cumpleanos-daily.cron";
import { SmtpEmailNotificationStrategy } from "../infrastructure/notifications/smtp-email-notification.strategy";
import {
  CELULA_SERVICIO_GATEWAY,
  CIPHER_SERVICE,
  GRUPO_FAMILIAR_REPOSITORY,
  MINISTERIO_REPOSITORY,
  NOTA_PASTORAL_REPOSITORY,
  NOTIFICATION_STRATEGY,
  REPORTE_FORMATTER,
  SEGUIMIENTO_REPOSITORY,
  UNIT_OF_WORK
} from "../infrastructure/persistence/persistence.tokens";
import { PrismaServicioCelulaGateway } from "../infrastructure/persistence/celula-servicio.gateway";
import { SamiReporteFormatter } from "../infrastructure/reports/sami-reporte.formatter";
import { PrismaGrupoFamiliarRepository } from "../infrastructure/persistence/repositories/prisma-grupo-familiar.repository";
import { PrismaMinisterioRepository } from "../infrastructure/persistence/repositories/prisma-ministerio.repository";
import { PrismaNotaPastoralRepository } from "../infrastructure/persistence/repositories/prisma-nota-pastoral.repository";
import { PrismaSeguimientoRepository } from "../infrastructure/persistence/repositories/prisma-seguimiento.repository";
import { PrismaUnitOfWork } from "../infrastructure/persistence/repositories/prisma-unit-of-work";
import { Aes256GcmCipherService } from "../infrastructure/security/aes-256-gcm-cipher.service";
import {
  AgendaController,
  AgendaPublicaIcsController
} from "./agenda.controller";
import { PlantillasTurnosController } from "./plantillas-turnos.controller";
import { TurnosAgendaController } from "./turnos-agenda.controller";
import { CancionesController } from "./canciones.controller";
import { CancioneroPdfBuilder } from "../infrastructure/cancionero/cancionero-pdf.builder";
import { CancioneroService } from "../infrastructure/cancionero/cancionero.service";
import { AlertasAusenciasController } from "./alertas-ausencias.controller";
import { BusquedaController } from "./busqueda.controller";
import { CelulasController } from "./celulas.controller";
import {
  DashboardController,
  UsuariosPreferenciasController
} from "./dashboard.controller";
import { NotificacionesController } from "./notificaciones.controller";
import { NotificacionesUsuarioController } from "./notificaciones-usuario.controller";
import { PlanLecturaController } from "./plan-lectura.controller";
import { PlanLecturaService } from "../infrastructure/lectura-biblica/plan-lectura.service";
import { PlanLecturaRecordatorioCron } from "../infrastructure/lectura-biblica/plan-lectura-recordatorio.cron";
import { PushNotificationService } from "../infrastructure/notifications/push-notification.service";
import { AsistenciaCelulaLiderStrategy } from "../infrastructure/notifications/bandeja/asistencia-celula-lider.strategy";
import { NotificacionesUsuarioService } from "../infrastructure/notifications/bandeja/notificaciones-usuario.service";
import { ReunionesProximasStrategy } from "../infrastructure/notifications/bandeja/reuniones-proximas.strategy";
import { TurnosUsuarioPendientesStrategy } from "../infrastructure/notifications/bandeja/turnos-usuario-pendientes.strategy";
import { RevertirAuditoriaService } from "../infrastructure/audit/revertir-auditoria.service";
import { DigestSemanalService } from "../infrastructure/notifications/digest-semanal.service";
import {
  AdminController,
  AdminNotificacionesController
} from "./admin.controller";
import { FamiliasController } from "./familias.controller";
import { IglesiasController } from "./iglesias.controller";
import { MinisteriosController } from "./ministerios.controller";
import { NotasConfidencialesController } from "./notas-confidenciales.controller";
import { PersonasController } from "./personas.controller";
import { ReportesController } from "./reportes.controller";
import { SeguimientosController } from "./seguimientos.controller";
import { SubgruposController } from "./subgrupos.controller";
import { TareasMinisterioController } from "./tareas-ministerio.controller";
import { BibliotecaController } from "./biblioteca.controller";
import {
  PortalController,
  PortalImagenLocalController
} from "./portal.controller";
import { AcompanamientoPastoralController } from "./acompanamiento-pastoral.controller";
import { PortalService } from "../infrastructure/portal/portal.service";
import { AnuncioImagenStorageAdapter } from "../infrastructure/portal/anuncio-imagen-storage.adapter";
import { PortalAgendaRecordatorioCron } from "../infrastructure/portal/portal-agenda-recordatorio.cron";
import { AcompanamientoPastoralService } from "../infrastructure/portal/acompanamiento-pastoral.service";
import { BibliotecaService } from "../infrastructure/biblioteca/biblioteca.service";
import { StorageMonitorService } from "../infrastructure/storage/storage-monitor.service";
import {
  LocalStorageMetricsFallbackAdapter,
  SupabaseStorageMetricsAdapter
} from "../infrastructure/storage/supabase-storage-metrics.adapter";
import {
  MaterialesController,
  SeriesMaterialController
} from "./materiales.controller";
import { UsuariosAvatarController } from "./usuarios-avatar.controller";
import { SupabaseStorageService } from "../infrastructure/storage/supabase-storage.service";

@Module({
  imports: [AuthModule],
  controllers: [
    AgendaController,
    AgendaPublicaIcsController,
    PlantillasTurnosController,
    TurnosAgendaController,
    CancionesController,
    AlertasAusenciasController,
    BusquedaController,
    CelulasController,
    DashboardController,
    UsuariosPreferenciasController,
    UsuariosAvatarController,
    AdminController,
    AdminNotificacionesController,
    NotificacionesController,
    NotificacionesUsuarioController,
    PlanLecturaController,
    FamiliasController,
    IglesiasController,
    PersonasController,
    ReportesController,
    MinisteriosController,
    SubgruposController,
    TareasMinisterioController,
    SeguimientosController,
    NotasConfidencialesController,
    SeriesMaterialController,
    MaterialesController,
    BibliotecaController,
    PortalController,
    PortalImagenLocalController,
    AcompanamientoPastoralController
  ],
  providers: [
    SupabaseStorageService,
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
    {
      provide: REPORTE_FORMATTER,
      useClass: SamiReporteFormatter
    },
    CumpleanosDailyCron,
    CelulaAsistenciaRecordatorioService,
    TurnosUsuarioPendientesStrategy,
    AsistenciaCelulaLiderStrategy,
    ReunionesProximasStrategy,
    NotificacionesUsuarioService,
    PortalService,
    AnuncioImagenStorageAdapter,
    PortalAgendaRecordatorioCron,
    AcompanamientoPastoralService,
    PlanLecturaService,
    PlanLecturaRecordatorioCron,
    RevertirAuditoriaService,
    DigestSemanalService,
    AgendaService,
    PlantillasTurnosService,
    TurnosReunionService,
    CancioneroPdfBuilder,
    CancioneroService,
    AlertasAusenciasService,
    BibliotecaService,
    ProcesosPastoralesService,
    PermisosMinisterioService,
    SuscripcionesSeguimientoService,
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
      provide: GRUPO_FAMILIAR_REPOSITORY,
      useClass: PrismaGrupoFamiliarRepository
    },
    {
      provide: ActualizarDatosPersonaUseCase,
      useFactory: (uow: IUnitOfWork) => new ActualizarDatosPersonaUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: AvanzarEtapaPersonaUseCase,
      useFactory: (uow: IUnitOfWork) => new AvanzarEtapaPersonaUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: CambiarEstadoPersonaUseCase,
      useFactory: (uow: IUnitOfWork) => new CambiarEstadoPersonaUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: CELULA_SERVICIO_GATEWAY,
      useClass: PrismaServicioCelulaGateway
    },
    {
      provide: ActualizarDisciplinaPersonaUseCase,
      useFactory: (uow: IUnitOfWork, celulas: IServicioCelulaGateway) =>
        new ActualizarDisciplinaPersonaUseCase(uow, celulas),
      inject: [UNIT_OF_WORK, CELULA_SERVICIO_GATEWAY]
    },
    {
      provide: GestionarGrupoFamiliarUseCase,
      useFactory: (uow: IUnitOfWork) => new GestionarGrupoFamiliarUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: AsignarIntegrantesMasivoUseCase,
      useFactory: (uow: IUnitOfWork) =>
        new AsignarIntegrantesMasivoUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: ObtenerDetalleMinisterioUseCase,
      useFactory: (
        ministerioRepo: IMinisterioRepository,
        personaRepo: IPersonaRepository
      ) => new ObtenerDetalleMinisterioUseCase(ministerioRepo, personaRepo),
      inject: [MINISTERIO_REPOSITORY, PERSONA_REPOSITORY]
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
      provide: RegistrarMiembroDirectoUseCase,
      useFactory: (uow: IUnitOfWork) => new RegistrarMiembroDirectoUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: ImportarPersonasLoteUseCase,
      useFactory: (uow: IUnitOfWork) => new ImportarPersonasLoteUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: EliminarPersonaPorErrorUseCase,
      useFactory: (uow: IUnitOfWork) => new EliminarPersonaPorErrorUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: AdministrarUsuarioUseCase,
      useFactory: (
        usuarioRepo: IUsuarioRepository,
        passwordHasher: IPasswordHasher
      ) => new AdministrarUsuarioUseCase(usuarioRepo, passwordHasher),
      inject: [USUARIO_REPOSITORY, PASSWORD_HASHER]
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
      provide: DesasignarDeMinisterioUseCase,
      useFactory: (uow: IUnitOfWork) => new DesasignarDeMinisterioUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: ObtenerReportesCongregacionalesUseCase,
      useFactory: (uow: IUnitOfWork) =>
        new ObtenerReportesCongregacionalesUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: ExportarReporteUseCase,
      useFactory: (uow: IUnitOfWork, formatter: IReporteFormatter) =>
        new ExportarReporteUseCase(uow, formatter),
      inject: [UNIT_OF_WORK, REPORTE_FORMATTER]
    },
    {
      provide: InicializarNuevaIglesiaUseCase,
      useFactory: (
        usuarioRepo: IUsuarioRepository,
        iglesiaRepo: IIglesiaRepository,
        tokenService: ITokenService
      ) =>
        new InicializarNuevaIglesiaUseCase(
          usuarioRepo,
          iglesiaRepo,
          tokenService
        ),
      inject: [USUARIO_REPOSITORY, IGLESIA_REPOSITORY, TOKEN_SERVICE]
    },
    {
      provide: InvitarUsuarioAIglesiaUseCase,
      useFactory: (
        usuarioRepo: IUsuarioRepository,
        iglesiaRepo: IIglesiaRepository,
        invRepo: IInvitacionIglesiaRepository,
        personaRepo: IPersonaRepository,
        notif: INotificationStrategy
      ) =>
        new InvitarUsuarioAIglesiaUseCase(
          usuarioRepo,
          iglesiaRepo,
          invRepo,
          personaRepo,
          notif
        ),
      inject: [
        USUARIO_REPOSITORY,
        IGLESIA_REPOSITORY,
        INVITACION_REPOSITORY,
        PERSONA_REPOSITORY,
        NOTIFICATION_STRATEGY
      ]
    },
    {
      provide: AceptarInvitacionUseCase,
      useFactory: (
        usuarioRepo: IUsuarioRepository,
        invRepo: IInvitacionIglesiaRepository,
        tokenService: ITokenService
      ) => new AceptarInvitacionUseCase(usuarioRepo, invRepo, tokenService),
      inject: [USUARIO_REPOSITORY, INVITACION_REPOSITORY, TOKEN_SERVICE]
    },
    {
      provide: RevocarInvitacionUseCase,
      useFactory: (
        usuarioRepo: IUsuarioRepository,
        invRepo: IInvitacionIglesiaRepository
      ) => new RevocarInvitacionUseCase(usuarioRepo, invRepo),
      inject: [USUARIO_REPOSITORY, INVITACION_REPOSITORY]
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
    },
    {
      provide: CompartirLoteNotasConfidencialesUseCase,
      useFactory: (uow: IUnitOfWork) =>
        new CompartirLoteNotasConfidencialesUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: RevocarReglaComparticionUseCase,
      useFactory: (uow: IUnitOfWork) =>
        new RevocarReglaComparticionUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: AceptarConfidencialidadCompartidaUseCase,
      useFactory: (uow: IUnitOfWork) =>
        new AceptarConfidencialidadCompartidaUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: ArchivarNotasConfidencialesUseCase,
      useFactory: (uow: IUnitOfWork) =>
        new ArchivarNotasConfidencialesUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    {
      provide: EditarNotaPastoralConfidencialUseCase,
      useFactory: (uow: IUnitOfWork, cipher: ICipherService) =>
        new EditarNotaPastoralConfidencialUseCase(uow, cipher),
      inject: [UNIT_OF_WORK, CIPHER_SERVICE]
    },
    {
      provide: EliminarNotaPastoralConfidencialUseCase,
      useFactory: (uow: IUnitOfWork) =>
        new EliminarNotaPastoralConfidencialUseCase(uow),
      inject: [UNIT_OF_WORK]
    },
    SupabaseStorageMetricsAdapter,
    LocalStorageMetricsFallbackAdapter,
    StorageMonitorService
  ]
})
export class PastoralModule {}
