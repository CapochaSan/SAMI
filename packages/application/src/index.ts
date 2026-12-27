export type { UseCase } from "./use-case.interface";

// Ports
export type { IUsuarioRepository } from "./ports/usuario.repository";
export type { IPasswordHasher } from "./ports/password-hasher.port";
export type {
  ITokenService,
  ParTokens,
  TokenPayload
} from "./ports/token-service.port";
export type {
  IUnitOfWork,
  TransactionalRepositories
} from "./ports/unit-of-work.port";
export type { ICipherService } from "./ports/cipher-service.port";
export type { IServicioCelulaGateway } from "./ports/servicio-celula.gateway";
export type {
  CumpleaneroNotificacion,
  DestinatarioNotificacion,
  INotificationStrategy,
  InvitacionNotificacion
} from "./ports/notification-strategy.port";
export type {
  GoogleUsuarioVerificado,
  IGoogleTokenVerifier
} from "./ports/google-token-verifier.port";
export type {
  ArchivoExportadoReporte,
  DocumentoReporteExportable,
  IReporteFormatter,
  SeccionReporteExportable
} from "./ports/reporte-formatter.port";

// Use cases - Reportes Estadísticos y Exportación (Bloque 4C)
export { ObtenerReportesCongregacionalesUseCase } from "./use-cases/reportes/obtener-reportes-congregacionales.use-case";
export type { ObtenerReportesCongregacionalesInput } from "./use-cases/reportes/obtener-reportes-congregacionales.use-case";
export { ExportarReporteUseCase } from "./use-cases/reportes/exportar-reporte.use-case";
export type { ExportarReporteInput } from "./use-cases/reportes/exportar-reporte.use-case";

// Use cases - Búsqueda Global Difusa (Bloque 4B)
export { BuscarGlobalUseCase } from "./use-cases/busqueda/buscar-global.use-case";
export type { BuscarGlobalInput } from "./use-cases/busqueda/buscar-global.use-case";

// Use cases - Notificaciones y Automatización
export { ProcesarRecordatoriosCumpleanosUseCase } from "./use-cases/notifications/procesar-recordatorios-cumpleanos.use-case";
export type { ProcesarRecordatoriosCumpleanosInput } from "./use-cases/notifications/procesar-recordatorios-cumpleanos.use-case";

// Use cases - Núcleo Pastoral (RN-01, RN-02, RN-03, RN-04)
export { RegistrarVisitanteUseCase } from "./use-cases/pastoral/registrar-visitante.use-case";
export { PromoverAMiembroUseCase } from "./use-cases/pastoral/promover-a-miembro.use-case";
export { AsignarAMinisterioUseCase } from "./use-cases/pastoral/asignar-a-ministerio.use-case";
export { DesasignarDeMinisterioUseCase } from "./use-cases/pastoral/desasignar-de-ministerio.use-case";
export type {
  DesasignarDeMinisterioInput,
  DesasignarDeMinisterioOutput
} from "./use-cases/pastoral/desasignar-de-ministerio.use-case";
export { ListarBandejaSeguimientoUseCase } from "./use-cases/pastoral/listar-bandeja-seguimiento.use-case";
export { RegistrarContactoOperativoUseCase } from "./use-cases/pastoral/registrar-contacto-operativo.use-case";
export { ObtenerResumenDashboardUseCase } from "./use-cases/pastoral/obtener-resumen-dashboard.use-case";
export type { ObtenerResumenDashboardInput } from "./use-cases/pastoral/obtener-resumen-dashboard.use-case";
export {
  ActualizarDatosPersonaUseCase,
  AvanzarEtapaPersonaUseCase
} from "./use-cases/pastoral/actualizar-datos-persona.use-case";
export type {
  ActualizarDatosPersonaInput,
  ActualizarDatosPersonaOutput,
  AvanzarEtapaPersonaInput,
  AvanzarEtapaPersonaOutput
} from "./use-cases/pastoral/actualizar-datos-persona.use-case";
export {
  ActualizarDisciplinaPersonaUseCase,
  CambiarEstadoPersonaUseCase
} from "./use-cases/pastoral/cambiar-estado-persona.use-case";
export type {
  ActualizarDisciplinaPersonaInput,
  ActualizarDisciplinaPersonaOutput,
  CambiarEstadoPersonaInput,
  CambiarEstadoPersonaOutput
} from "./use-cases/pastoral/cambiar-estado-persona.use-case";
export {
  GestionarGrupoFamiliarUseCase,
  hidratarGrupoFamiliar
} from "./use-cases/pastoral/gestionar-grupo-familiar.use-case";
export type {
  GestionarGrupoFamiliarInput,
  GestionarGrupoFamiliarOutput
} from "./use-cases/pastoral/gestionar-grupo-familiar.use-case";
export { AsignarIntegrantesMasivoUseCase } from "./use-cases/pastoral/asignar-integrantes-masivo.use-case";
export { ObtenerDetalleMinisterioUseCase } from "./use-cases/pastoral/obtener-detalle-ministerio.use-case";
export type { ObtenerDetalleMinisterioInput } from "./use-cases/pastoral/obtener-detalle-ministerio.use-case";
export { RegistrarMiembroDirectoUseCase } from "./use-cases/pastoral/registrar-miembro-directo.use-case";
export { ImportarPersonasLoteUseCase } from "./use-cases/pastoral/importar-personas-lote.use-case";
export type { ImportarPersonasLoteInput } from "./use-cases/pastoral/importar-personas-lote.use-case";
export { EliminarPersonaPorErrorUseCase } from "./use-cases/pastoral/eliminar-persona-por-error.use-case";
export type {
  EliminarPersonaPorErrorInput,
  EliminarPersonaPorErrorOutput
} from "./use-cases/pastoral/eliminar-persona-por-error.use-case";

// Use cases - Confidencialidad y Secreto Pastoral (RN-06 - ACL individual revocable)
export { CrearNotaPastoralConfidencialUseCase } from "./use-cases/confidencialidad/crear-nota-pastoral-confidencial.use-case";
export { CompartirNotaPastoralUseCase } from "./use-cases/confidencialidad/compartir-nota-pastoral.use-case";
export { RevocarAccesoNotaPastoralUseCase } from "./use-cases/confidencialidad/revocar-acceso-nota-pastoral.use-case";
export { ConsultarNotasConfidencialesPersonaUseCase } from "./use-cases/confidencialidad/consultar-notas-confidenciales-persona.use-case";
export { ListarNotasConfidencialesUsuarioUseCase } from "./use-cases/confidencialidad/listar-notas-confidenciales-usuario.use-case";
export type { ListarNotasConfidencialesUsuarioInput } from "./use-cases/confidencialidad/listar-notas-confidenciales-usuario.use-case";
export { ConsultarAuditoriaNotaConfidencialUseCase } from "./use-cases/confidencialidad/consultar-auditoria-nota-confidencial.use-case";
export type { ConsultarAuditoriaNotaInput } from "./use-cases/confidencialidad/consultar-auditoria-nota-confidencial.use-case";
export {
  AceptarConfidencialidadCompartidaUseCase,
  ArchivarNotasConfidencialesUseCase,
  CompartirLoteNotasConfidencialesUseCase,
  EditarNotaPastoralConfidencialUseCase,
  EliminarNotaPastoralConfidencialUseCase,
  RevocarReglaComparticionUseCase
} from "./use-cases/confidencialidad/gestion-avanzada-consejeria.use-cases";
export type {
  AceptarConfidencialidadInput,
  AceptarConfidencialidadOutput,
  ArchivarNotasConfidencialesInput,
  ArchivarNotasConfidencialesOutput,
  CompartirLoteNotasConfidencialesInput,
  CompartirLoteNotasConfidencialesOutput,
  EditarNotaPastoralInput,
  EditarNotaPastoralOutput,
  EliminarNotaPastoralInput,
  EliminarNotaPastoralOutput,
  RevocarReglaComparticionInput,
  RevocarReglaComparticionOutput
} from "./use-cases/confidencialidad/gestion-avanzada-consejeria.use-cases";

// Use cases - Base Fase 1
export { RegistrarVisitanteNuevoUseCase } from "./use-cases/registrar-visitante-nuevo.use-case";
export { TransicionarEstadoPersonaUseCase } from "./use-cases/transicionar-estado-persona.use-case";
export type {
  TransicionarEstadoPersonaInput,
  TransicionarEstadoPersonaOutput
} from "./use-cases/transicionar-estado-persona.use-case";
export { AsignarTitularMinisterioUseCase } from "./use-cases/asignar-titular-ministerio.use-case";
export type { AsignarTitularMinisterioInput } from "./use-cases/asignar-titular-ministerio.use-case";

// Use cases - Onboarding Multi-Acceso, Invitaciones e Iglesia (Bloque 4D)
export { SolicitarCodigoRegistroUseCase } from "./use-cases/onboarding/solicitar-codigo-registro.use-case";
export type {
  SolicitarCodigoRegistroInput,
  SolicitarCodigoRegistroOutput
} from "./use-cases/onboarding/solicitar-codigo-registro.use-case";
export { CompletarRegistroConCodigoUseCase } from "./use-cases/onboarding/completar-registro-con-codigo.use-case";
export type { CompletarRegistroConCodigoInput } from "./use-cases/onboarding/completar-registro-con-codigo.use-case";
export { AutenticarConGoogleUseCase } from "./use-cases/onboarding/autenticar-con-google.use-case";
export type { AutenticarConGoogleInput } from "./use-cases/onboarding/autenticar-con-google.use-case";
export { InvitarUsuarioAIglesiaUseCase } from "./use-cases/onboarding/invitar-usuario-a-iglesia.use-case";
export type { InvitarUsuarioAIglesiaInput } from "./use-cases/onboarding/invitar-usuario-a-iglesia.use-case";
export { AceptarInvitacionUseCase } from "./use-cases/onboarding/aceptar-invitacion.use-case";
export type { AceptarInvitacionInput } from "./use-cases/onboarding/aceptar-invitacion.use-case";
export { RevocarInvitacionUseCase } from "./use-cases/onboarding/revocar-invitacion.use-case";
export type {
  RevocarInvitacionInput,
  RevocarInvitacionOutput
} from "./use-cases/onboarding/revocar-invitacion.use-case";
export { InicializarNuevaIglesiaUseCase } from "./use-cases/onboarding/inicializar-nueva-iglesia.use-case";
export type {
  InicializarNuevaIglesiaInput,
  InicializarNuevaIglesiaOutput
} from "./use-cases/onboarding/inicializar-nueva-iglesia.use-case";

// Use cases - Autenticación y Usuarios (RBAC)
export { LoginUseCase } from "./use-cases/auth/login.use-case";
export type {
  LoginInput,
  LoginOutput,
  UsuarioAutenticadoResumen
} from "./use-cases/auth/login.use-case";
export { RegistrarUsuarioUseCase } from "./use-cases/auth/registrar-usuario.use-case";
export type { RegistrarUsuarioInput } from "./use-cases/auth/registrar-usuario.use-case";
export { ObtenerPerfilUsuarioUseCase } from "./use-cases/auth/obtener-perfil-usuario.use-case";
export type { ObtenerPerfilUsuarioInput } from "./use-cases/auth/obtener-perfil-usuario.use-case";
export { AdministrarUsuarioUseCase } from "./use-cases/auth/administrar-usuario.use-case";
export type { AdministrarUsuarioResultado } from "./use-cases/auth/administrar-usuario.use-case";

// Bounded Context: Campamentos (Convergencia Ecosistema v2.0.0)
export * from "./campamentos";
