// Errors
export {
  BusinessRuleViolationError,
  DomainError,
  InvalidStateTransitionError,
  InvalidValueObjectError
} from "./errors/domain-errors";
export type {
  CodigoErrorDominio,
  ReglaNegocio
} from "./errors/domain-errors";
export {
  CredencialesInvalidasError,
  PermisoDenegadoError,
  UsuarioInactivoError
} from "./errors/auth-errors";
export {
  AccesoConfidencialDenegadoError,
  ComparticionInvalidaError
} from "./errors/confidencialidad-errors";

// Value Objects
export { Telefono } from "./value-objects/telefono.vo";
export { Email } from "./value-objects/email.vo";
export { CategoriaEtaria, RangoEtario } from "./value-objects/rango-etario.vo";

// States (Patrón State)
export {
  ESTADOS_ACTIVOS,
  ESTADOS_SALIDA,
  EstadoPersona,
  NOMBRES_ESTADO_PERSONA,
  esEstadoActivo,
  esEstadoSalida,
  esEstadoTerminal
} from "./states/estado-persona.enum";
export {
  AsistenteRecurrenteState,
  EnDiscipuladoState,
  FallecidoState,
  InactivoState,
  MiembroBautizadoState,
  TrasladadoState,
  VisitanteNuevoState,
  obtenerEstadoPersonaState
} from "./states/estado-persona.state";
export type {
  ContextoValidacionTransicion,
  IEstadoPersonaState
} from "./states/estado-persona.state";

// Entities
export {
  EstadoCivil,
  Persona,
  Sexo,
  TipoIncorporacion
} from "./entities/persona.entity";
export type {
  PersonaProps,
  SolicitudActualizarDatosPersonales,
  SolicitudAvanzarEtapa,
  SolicitudDisciplinaPastoral,
  SolicitudEliminarPorError,
  SolicitudPromocionMiembro,
  SolicitudReactivacion,
  SolicitudTransicionEstado,
  SolicitudVisitaExistente
} from "./entities/persona.entity";
export {
  GrupoFamiliar,
  RolFamiliar
} from "./entities/grupo-familiar.entity";
export type {
  GrupoFamiliarProps,
  IntegranteFamilia
} from "./entities/grupo-familiar.entity";
export {
  Ministerio,
  RolEnMinisterio,
  normalizarRolEnMinisterio
} from "./entities/ministerio.entity";
export {
  calcularEstaSirviendo,
  esRolCelulaDeServicio,
  esRolMinisterioDeServicio,
  esRolSubgrupoDeServicio
} from "./policies/servicio-activo.policy";
export type {
  AsignacionServicioCelulaView,
  AsignacionServicioMinisterioView
} from "./policies/servicio-activo.policy";
export type {
  AsignacionMinisterio,
  ConfiguracionPestanasMinisterio,
  MinisterioProps,
  OpcionesAsignarTitular,
  SolicitudIncorporarMiembro
} from "./entities/ministerio.entity";
export { Seguimiento, TipoSeguimiento } from "./entities/seguimiento.entity";
export type { CrearSeguimientoProps } from "./entities/seguimiento.entity";
export {
  NOMBRES_ROL_SISTEMA,
  ROLES_CON_ACCESO_MVP,
  RolSistema,
  esRolAdminTecnico,
  esRolPastoralAutorizado
} from "./entities/rol-sistema.enum";
export {
  EstadoVinculacion,
  ProveedorAuth,
  Usuario
} from "./entities/usuario.entity";
export type { UsuarioProps } from "./entities/usuario.entity";
export { Iglesia } from "./entities/iglesia.entity";
export type { IglesiaProps } from "./entities/iglesia.entity";
export {
  EstadoInvitacion,
  InvitacionIglesia
} from "./entities/invitacion-iglesia.entity";
export type { InvitacionIglesiaProps } from "./entities/invitacion-iglesia.entity";
export {
  CodigoVerificacionEmail,
  MAX_INTENTOS_CODIGO_VERIFICACION
} from "./entities/codigo-verificacion-email.entity";
export type { CodigoVerificacionEmailProps } from "./entities/codigo-verificacion-email.entity";
export { AccesoCompartido } from "./entities/acceso-compartido.entity";
export type { AccesoCompartidoProps } from "./entities/acceso-compartido.entity";
export {
  AuditoriaAccesoConfidencial,
  TipoEventoAuditoriaConfidencial
} from "./entities/auditoria-acceso-confidencial.entity";
export type { AuditoriaAccesoConfidencialProps } from "./entities/auditoria-acceso-confidencial.entity";
export {
  CategoriaNotaConfidencial,
  NotaPastoralConfidencial
} from "./entities/nota-pastoral-confidencial.entity";
export type { NotaPastoralConfidencialProps } from "./entities/nota-pastoral-confidencial.entity";
export {
  ReglaComparticionConsejeria,
  TipoAlcanceComparticion
} from "./entities/regla-comparticion-consejeria.entity";
export type { ReglaComparticionConsejeriaProps } from "./entities/regla-comparticion-consejeria.entity";
export {
  EstadoProcesoPastoral,
  ProcesoPastoral
} from "./entities/proceso-pastoral.entity";
export type { ProcesoPastoralProps } from "./entities/proceso-pastoral.entity";

// Factories (Patrón Factory)
export { PersonaFactory } from "./factories/persona.factory";
export type {
  AltaMiembroDirectoParams,
  AltaVisitanteNuevoParams,
  ResultadoAltaMiembroDirecto,
  ResultadoAltaVisitanteNuevo
} from "./factories/persona.factory";
export { MinisterioFactory } from "./factories/ministerio.factory";
export type { CrearMinisterioParams } from "./factories/ministerio.factory";

// Repository Ports (Patrón Repository)
export type {
  IPersonaRepository,
  OpcionesBusquedaDifusaPersona,
  ResultadoBusquedaDifusaPersona
} from "./ports/persona.repository";
export type {
  IMinisterioRepository,
  OpcionesBusquedaDifusaMinisterio,
  ResultadoBusquedaDifusaMinisterio
} from "./ports/ministerio.repository";
export type { IGrupoFamiliarRepository } from "./ports/grupo-familiar.repository";
export type { ISeguimientoRepository } from "./ports/seguimiento.repository";
export type { INotaPastoralRepository } from "./ports/nota-pastoral.repository";
export type {
  ICodigoVerificacionRepository,
  IIglesiaRepository,
  IInvitacionIglesiaRepository
} from "./ports/onboarding.repositories";

export { obtenerFechaHoyArgentina } from "./shared/fecha-argentina";
export type { FechaCalendarioArgentina } from "./shared/fecha-argentina";

// Shared utilities
export { generarIdDominio } from "./shared/id-generator";
export {
  calcularDuracionDesdeHoras,
  resolverEstadoEfectivoReunion,
  sumarMinutosAHora
} from "./agenda/estado-reunion";
export type {
  EstadoEfectivoReunion,
  EstadoEfectivoReunionResult,
  ResolverEstadoEfectivoInput
} from "./agenda/estado-reunion";
export {
  DURACION_FALLBACK_TURNO_MS,
  DetectorConflictoTurnoStrategy,
  MENSAJE_PERSONA_NO_HABILITADA_TURNO
} from "./agenda/detector-conflicto-turno.strategy";
export type {
  AsignacionTurnoExistenteInput,
  ConflictoHorarioTurno,
  EstadoTurnoDominio,
  EvaluarElegibilidadTurnoInput,
  ResultadoElegibilidadTurno,
  ReunionTurnoIntervaloInput
} from "./agenda/detector-conflicto-turno.strategy";
export {
  PermisoGestionTurnoPolicy,
  resolverTareasEfectivasParaRutina,
  validarCupoTareaTurno
} from "./agenda/permiso-gestion-turno.policy";
export type {
  ConfigTareaRutinaInput,
  ContextoDelegacionTurnos,
  ContextoEdicionPlantillaTareas,
  ContextoGestionTurnosGrupo,
  ResultadoValidacionCupoTarea,
  TareaEfectivaRutina,
  TareaPlantillaBaseInput,
  ValidacionCupoTareaInput
} from "./agenda/permiso-gestion-turno.policy";
export {
  DetectorAusenciasConsecutivasStrategy,
  ESTADOS_EXCLUIDOS_ALERTA_AUSENCIA,
  UMBRAL_AUSENCIAS_DEFAULT,
  UMBRAL_AUSENCIAS_MAX,
  UMBRAL_AUSENCIAS_MIN
} from "./acompanamiento/detector-ausencias-consecutivas.strategy";
export type {
  EncuentroAsistenciaEvaluacionInput,
  GestionAlertaAusenciaPreviaInput,
  PersonaAlertaAusenciaInput,
  ResultadoEvaluacionAusencia
} from "./acompanamiento/detector-ausencias-consecutivas.strategy";

// Bounded Context: Campamentos (Convergencia Ecosistema v2.0.0)
export * from "./campamentos";

// Módulo transversal: Cancionero Congregacional (Fase 17 / v2.12.0)
export * from "./cancionero";

// Notificaciones híbridas y seguridad de rutas (Fase 19 / v2.14.0)
export * from "./notificaciones";

// Plan de Lectura Anual Personal (Fase 20 / v2.15.0)
export * from "./lectura-biblica";

// Portal de Miembros (Fase 22 / v2.18.0)
export * from "./portal";
