import {
  AccesoActivoNotaDto,
  AccesoNotaCelulaDto,
  AceptarConfidencialidadDto,
  ActualizarCelulaSchema,
  ActualizarCronogramaDto,
  ActualizarCronogramaSchema,
  ActualizarEspacioComunDto,
  ActualizarEspacioComunSchema,
  ActualizarDisciplinaPersonaDto,
  ActualizarDisciplinaPersonaSchema,
  ActualizarEncuentroCelulaSchema,
  ActualizarMinisterioDto,
  ActualizarMinisterioSchema,
  ActualizarNotaReunionDto,
  ActualizarNotaReunionSchema,
  ActualizarPeriodoRecesoDto,
  ActualizarPeriodoRecesoSchema,
  ActualizarPermisosUsuarioDto,
  ActualizarPermisosUsuarioSchema,
  ActualizarPersonaDto,
  ActualizarPersonaSchema,
  ActualizarReunionAgendaDto,
  ActualizarReunionAgendaSchema,
  ActualizarRolUsuarioSchema,
  ActualizarTipoTareaMinisterioSchema,
  AgregarIntegrantesCelulaSchema,
  ArchivarNotasLoteDto,
  AsignacionMasivaMinisterioOutput,
  AsignacionTareaMinisterioDto,
  AsignarAMinisterioOutput,
  AsignarAMinisterioSchema,
  AsistenciaEncuentroItemDto,
  AuditoriaConfidencialItemDto,
  AuthResponseDto,
  AvanzarEtapaPersonaDto,
  AvanzarEtapaPersonaSchema,
  BandejaSeguimientoItemDto,
  BusquedaGlobalQuerySchema,
  BusquedaGlobalResponseDto,
  CalendarioAgendaResponseDto,
  CambiarEstadoPersonaDto,
  CambiarEstadoPersonaSchema,
  CambiarEstadoUsuarioSchema,
  CanalContactoOperativoDto,
  CategoriaNotaConfidencialDto,
  CelulaDetalleDto,
  CelulaResumenDto,
  CompartirLoteNotasConfidencialesDto,
  CompartirLoteNotasConfidencialesSchema,
  CompartirNotaCelulaSchema,
  CompartirNotaPastoralOutput,
  CompartirNotaPastoralSchema,
  ConsultarNotasConfidencialesPersonaOutput,
  CrearAsignacionTareaSchema,
  CrearCelulaSchema,
  CrearCodigoUnionDto,
  CrearCodigoUnionSchema,
  CrearCronogramaDto,
  CrearCronogramaSchema,
  CrearEspacioComunDto,
  CrearEspacioComunSchema,
  CrearPeriodoRecesoDto,
  CrearPeriodoRecesoSchema,
  EspacioComunDto,
  PeriodoRecesoDto,
  CrearEncuentroCelulaSchema,
  CrearInvitacionSchema,
  CrearMinisterioSchema,
  CrearNotaConfidencialOutput,
  CrearNotaConfidencialSchema,
  CrearNotaPersonalCelulaSchema,
  CrearNotaReunionDto,
  CrearNotaReunionSchema,
  CrearReunionAgendaDto,
  CrearReunionAgendaSchema,
  CrearSeguimientoCelulaSchema,
  CrearTipoTareaMinisterioSchema,
  CronogramaActividadDto,
  CumpleaneroDelMesDto,
  CumpleaneroMinisterioDto,
  DashboardResumenOutput,
  DetalleMinisterioOutput,
  EliminarPersonaPorErrorSchema,
  EncuentroCelulaDetalleDto,
  EncuentroCelulaResumenDto,
  EstadoAsignacionTareaDto,
  EstadoCivilDto,
  EstadoEventoAgendaDto,
  EstadoInvitacionDto,
  EstadoPersonaDto,
  EstadoPersonaSchema,
  EstadoVinculacionDto,
  ExportarTablaPersonalizadaDto,
  FormatoReporteExportableDto,
  FrecuenciaCelulaDto,
  FrecuenciaCronogramaDto,
  GestionarFamiliaDto,
  GestionarFamiliaSchema,
  GraficoBarrasPdfDto,
  GrupoFamiliarDetalleDto,
  GuardarAsistenciaEncuentroSchema,
  ImportarPersonasLoteDto,
  ImportarPersonasLoteOutput,
  ImportarPersonasLoteSchema,
  InicializarIglesiaSchema,
  IntegranteCelulaDto,
  IntegranteDetalleMinisterioDto,
  IntegranteFamiliaDetalleDto,
  InvitacionResumenDto,
  KpiCardPdfDto,
  ListarBandejaSeguimientoOutput,
  ListarNotasConfidencialesUsuarioOutput,
  ActualizarProcesoPastoralDto,
  ConcluirProcesoPastoralDto,
  CrearProcesoPastoralDto,
  EditarNotaConfidencialDto,
  EstadoProcesoPastoralDto,
  ProcesoPastoralResumenDto,
  LoginRequestDto,
  LoginRequestSchema,
  NivelAccesoMinisterioDto,
  NotaConfidencialVisibleDto,
  NotaPersonalCelulaVisibleDto,
  NotaReunionDto,
  OcurrenciaCalendarioDto,
  PermisoMinisterioUsuarioDto,
  PersonaCelulaResumenDto,
  ProcesarRecordatoriosCumpleanosOutput,
  PromoverAMiembroOutput,
  PromoverAMiembroSchema,
  RegistrarContactoOperativoOutput,
  RegistrarMiembroDirectoOutput,
  RegistrarMiembroDirectoSchema,
  RegistrarSeguimientoOperativoPersonaDto,
  RegistrarSeguimientoOperativoPersonaSchema,
  RegistrarVisitanteOutput,
  RegistrarVisitanteSchema,
  ReglaComparticionResumenDto,
  ReporteCelulasResponseDto,
  ReportesCongregacionalesResponseDto,
  ReporteTareasMinisterioResponseDto,
  ResetearPasswordUsuarioSchema,
  ResultadoBusquedaMinisterioDto,
  ResultadoBusquedaPersonaDto,
  ReunionAgendaDto,
  RevocarAccesoNotaCelulaSchema,
  RevocarAccesoNotaPastoralOutput,
  RolEnCelulaDto,
  RolEnMinisterioDto,
  RolFamiliarDto,
  RolSistema,
  SeguimientoCelulaDto,
  SexoDto,
  SolicitarCodigoRegistroSchema,
  SuscribirMinisterioCronogramaDto,
  SuscribirMinisterioCronogramaSchema,
  SuscripcionCronogramaDto,
  TipoEventoAgendaDto,
  TipoAlcanceComparticionDto,
  TipoIncorporacionDto,
  TipoReporteExportableDto,
  TipoSeguimientoCelulaDto,
  TipoTareaMinisterioDto,
  UsuarioPerfilDto,
  VerificarCodigoYCrearUsuarioSchema,
  VisibilidadAgendaDto,
  CodigoUnionIglesiaDto,
  UnirsePorCodigoDto,
  UnirsePorCodigoSchema,
  VigenciaCodigoUnionDto,
  RolEnSubgrupoSchema,
  RolEnSubgrupoDto,
  CrearSubgrupoSchema,
  CrearSubgrupoDto,
  ActualizarSubgrupoSchema,
  ActualizarSubgrupoDto,
  AsignarIntegrantesSubgrupoSchema,
  AsignarIntegrantesSubgrupoDto,
  CrearEncuentroSubgrupoSchema,
  CrearEncuentroSubgrupoDto,
  IntegranteSubgrupoDto,
  SubgrupoResumenDto,
  SubgrupoDetalleDto,
  EncuentroSubgrupoDto,
  PestanaMinisterioIdDto,
  PestanaMinisterioOcultableDto,
  ConfiguracionPestanasMinisterioDto,
  ConfiguracionPestanasMinisterioSchema,
  WidgetDashboardIdDto,
  ConfiguracionDashboardDto,
  ConfiguracionDashboardSchema,
  PORTADA_AJUSTE_MODOS,
  PortadaAjusteModoSchema,
  PortadaAjusteModoDto
} from "@sami/contracts";

export {
  ActualizarCelulaSchema,
  ActualizarCronogramaSchema,
  ActualizarEspacioComunSchema,
  ActualizarDisciplinaPersonaSchema,
  ActualizarEncuentroCelulaSchema,
  ActualizarMinisterioSchema,
  ActualizarNotaReunionSchema,
  ActualizarPeriodoRecesoSchema,
  ActualizarPermisosUsuarioSchema,
  ActualizarPersonaSchema,
  ActualizarReunionAgendaSchema,
  ActualizarRolUsuarioSchema,
  ActualizarTipoTareaMinisterioSchema,
  AgregarIntegrantesCelulaSchema,
  AsignarAMinisterioSchema,
  AvanzarEtapaPersonaSchema,
  BusquedaGlobalQuerySchema,
  CambiarEstadoPersonaSchema,
  CambiarEstadoUsuarioSchema,
  CompartirLoteNotasConfidencialesSchema,
  CompartirNotaCelulaSchema,
  CompartirNotaPastoralSchema,
  CrearAsignacionTareaSchema,
  CrearCelulaSchema,
  CrearCodigoUnionSchema,
  CrearCronogramaSchema,
  CrearEspacioComunSchema,
  CrearPeriodoRecesoSchema,
  CrearEncuentroCelulaSchema,
  CrearInvitacionSchema,
  CrearMinisterioSchema,
  CrearNotaConfidencialSchema,
  CrearNotaPersonalCelulaSchema,
  CrearNotaReunionSchema,
  CrearReunionAgendaSchema,
  CrearSeguimientoCelulaSchema,
  CrearTipoTareaMinisterioSchema,
  EliminarPersonaPorErrorSchema,
  EstadoPersonaSchema,
  GestionarFamiliaSchema,
  GuardarAsistenciaEncuentroSchema,
  ImportarPersonasLoteSchema,
  InicializarIglesiaSchema,
  LoginRequestSchema,
  PromoverAMiembroSchema,
  RegistrarMiembroDirectoSchema,
  RegistrarSeguimientoOperativoPersonaSchema,
  RegistrarVisitanteSchema,
  ResetearPasswordUsuarioSchema,
  RevocarAccesoNotaCelulaSchema,
  RolSistema,
  SolicitarCodigoRegistroSchema,
  SuscribirMinisterioCronogramaSchema,
  UnirsePorCodigoSchema,
  VerificarCodigoYCrearUsuarioSchema
};

export type {
  VisibilidadAgendaDto,
  EspacioComunDto,
  PeriodoRecesoDto,
  ActualizarEspacioComunDto,
  CrearEspacioComunDto,
  CrearPeriodoRecesoDto,
  CodigoUnionIglesiaDto,
  CrearCodigoUnionDto,
  UnirsePorCodigoDto,
  VigenciaCodigoUnionDto,
  AccesoActivoNotaDto,
  AceptarConfidencialidadDto,
  ActualizarCronogramaDto,
  ActualizarDisciplinaPersonaDto,
  ActualizarMinisterioDto,
  ActualizarNotaReunionDto,
  ActualizarPeriodoRecesoDto,
  ActualizarPermisosUsuarioDto,
  ActualizarPersonaDto,
  ActualizarReunionAgendaDto,
  ArchivarNotasLoteDto,
  AsignacionMasivaMinisterioOutput,
  AsignarAMinisterioOutput,
  AuditoriaConfidencialItemDto,
  AuthResponseDto,
  AvanzarEtapaPersonaDto,
  BandejaSeguimientoItemDto,
  BusquedaGlobalResponseDto,
  CalendarioAgendaResponseDto,
  CambiarEstadoPersonaDto,
  CanalContactoOperativoDto,
  CategoriaNotaConfidencialDto,
  CompartirLoteNotasConfidencialesDto,
  CompartirNotaPastoralOutput,
  ConsultarNotasConfidencialesPersonaOutput,
  CrearCronogramaDto,
  CrearNotaConfidencialOutput,
  CrearNotaReunionDto,
  CrearReunionAgendaDto,
  CronogramaActividadDto,
  CumpleaneroDelMesDto,
  CumpleaneroMinisterioDto,
  DashboardResumenOutput,
  DetalleMinisterioOutput,
  EstadoEventoAgendaDto,
  FrecuenciaCronogramaDto,
  NotaReunionDto,
  OcurrenciaCalendarioDto,
  ReunionAgendaDto,
  SuscribirMinisterioCronogramaDto,
  SuscripcionCronogramaDto,
  TipoEventoAgendaDto,
  EstadoCivilDto,
  EstadoInvitacionDto,
  EstadoPersonaDto,
  EstadoVinculacionDto,
  FormatoReporteExportableDto,
  GestionarFamiliaDto,
  GrupoFamiliarDetalleDto,
  ImportarPersonasLoteDto,
  ImportarPersonasLoteOutput,
  IntegranteDetalleMinisterioDto,
  IntegranteFamiliaDetalleDto,
  InvitacionResumenDto,
  ListarBandejaSeguimientoOutput,
  ListarNotasConfidencialesUsuarioOutput,
  ActualizarProcesoPastoralDto,
  ConcluirProcesoPastoralDto,
  CrearProcesoPastoralDto,
  EditarNotaConfidencialDto,
  EstadoProcesoPastoralDto,
  ProcesoPastoralResumenDto,
  LoginRequestDto,
  NivelAccesoMinisterioDto,
  NotaConfidencialVisibleDto,
  PermisoMinisterioUsuarioDto,
  ProcesarRecordatoriosCumpleanosOutput,
  PromoverAMiembroOutput,
  RegistrarContactoOperativoOutput,
  RegistrarMiembroDirectoOutput,
  RegistrarSeguimientoOperativoPersonaDto,
  RegistrarVisitanteOutput,
  ReglaComparticionResumenDto,
  ReportesCongregacionalesResponseDto,
  ResultadoBusquedaMinisterioDto,
  ResultadoBusquedaPersonaDto,
  RevocarAccesoNotaPastoralOutput,
  RolEnMinisterioDto,
  RolEnSubgrupoDto,
  RolFamiliarDto,
  SexoDto,
  TipoAlcanceComparticionDto,
  TipoIncorporacionDto,
  TipoReporteExportableDto,
  UsuarioPerfilDto
};

export const PromoverFormWebSchema = PromoverAMiembroSchema.pick({
  tipoIncorporacion: true,
  fechaBautismo: true,
  iglesiaOrigen: true,
  notaPastoral: true
});

export interface PersonaListaItemDto {
  id: string;
  nombre: string;
  apellido: string;
  nombreCompleto: string;
  dni?: string | null;
  telefono: string | null;
  email: string | null;
  fechaVisita: string | null;
  fechaNacimiento: string | null;
  sexo?: SexoDto | null;
  estadoCivil?: EstadoCivilDto | null;
  barrioZona?: string | null;
  domicilio?: string | null;
  tutorNombre?: string | null;
  telefonoEmergencia?: string | null;
  discipuladorId?: string | null;
  tieneDiscipulador?: boolean;
  estaSirviendo?: boolean;
  edad: number | null;
  categoriaEtaria: string | null;
  estado: EstadoPersonaDto;
  estadoPrevio: EstadoPersonaDto | null;
  transicionesDisponibles?: EstadoPersonaDto[];
  fechaBautismo: string | null;
  bautismoAprobadoPorId: string | null;
  tipoIncorporacion: TipoIncorporacionDto | null;
  iglesiaOrigen: string | null;
  enDisciplina?: boolean;
  fechaInicioDisciplina?: string | null;
  motivoDisciplina?: string | null;
  notaLevantamientoDisciplina?: string | null;
  elegibleDisciplina?: boolean;
  ministerios?: Array<{
    ministerioId: string;
    ministerioNombre: string;
    rolEnMinisterio: RolEnMinisterioDto;
  }>;
  celulas?: PersonaCelulaResumenDto[];
}

export interface AsignacionMinisterioPersonaDto {
  ministerioId: string;
  ministerioNombre: string;
  esSensible: boolean;
  colorAcento?: string | null;
  logoUrl?: string | null;
  rolEnMinisterio: string;
  esEncargado?: boolean;
  activa?: boolean;
  suspendidaPorDisciplina?: boolean;
  esExcepcionAutorizada: boolean;
  fechaAsignacion: string;
}

export interface SeguimientoOperativoItemDto {
  id: string;
  tipo: string;
  fecha: string;
  autorId: string;
  nota: string;
  estadoAnterior: EstadoPersonaDto | null;
  estadoNuevo: EstadoPersonaDto | null;
  completado: boolean;
  fechaCompletado: string | null;
}

export interface PersonaDetalleDto extends PersonaListaItemDto {
  discipuladorNombre?: string | null;
  grupoFamiliar?: GrupoFamiliarDetalleDto | null;
  asignacionesMinisterio: AsignacionMinisterioPersonaDto[];
  celulas?: Array<
    PersonaCelulaResumenDto & {
      colorAcento?: string;
      activa?: boolean;
      suspendidaPorDisciplina?: boolean;
    }
  >;
  usuarioVinculado?: {
    id: string;
    email: string;
    rol: string;
    activo: boolean;
  } | null;
  seguimientosOperativos: SeguimientoOperativoItemDto[];
  subgrupos?: Array<{
    id: string;
    subgrupoId: string;
    subgrupoNombre: string;
    ministerioId: string;
    ministerioNombre: string;
    rol: string;
    activo: boolean;
    suspendidaPorDisciplina: boolean;
    fechaAlta: string;
    fechaBaja: string | null;
  }>;
}

export interface UsuarioSinIglesiaDto {
  id: string;
  email: string;
  proveedorAuth: string;
  creadoEn: string;
}

export type {
  AccesoNotaCelulaDto,
  AsignacionTareaMinisterioDto,
  AsistenciaEncuentroItemDto,
  CelulaDetalleDto,
  CelulaResumenDto,
  EncuentroCelulaDetalleDto,
  EncuentroCelulaResumenDto,
  EstadoAsignacionTareaDto,
  ExportarTablaPersonalizadaDto,
  FrecuenciaCelulaDto,
  GraficoBarrasPdfDto,
  IntegranteCelulaDto,
  KpiCardPdfDto,
  NotaPersonalCelulaVisibleDto,
  PersonaCelulaResumenDto,
  ReporteCelulasResponseDto,
  ReporteTareasMinisterioResponseDto,
  RolEnCelulaDto,
  SeguimientoCelulaDto,
  TipoSeguimientoCelulaDto,
  TipoTareaMinisterioDto,
  CrearSubgrupoDto,
  ActualizarSubgrupoDto,
  AsignarIntegrantesSubgrupoDto,
  CrearEncuentroSubgrupoDto,
  IntegranteSubgrupoDto,
  SubgrupoResumenDto,
  SubgrupoDetalleDto,
  EncuentroSubgrupoDto,
  PestanaMinisterioIdDto,
  PestanaMinisterioOcultableDto,
  ConfiguracionPestanasMinisterioDto,
  WidgetDashboardIdDto,
  ConfiguracionDashboardDto,
  PortadaAjusteModoDto
};

export {
  RolEnSubgrupoSchema,
  CrearSubgrupoSchema,
  ActualizarSubgrupoSchema,
  AsignarIntegrantesSubgrupoSchema,
  CrearEncuentroSubgrupoSchema,
  ConfiguracionPestanasMinisterioSchema,
  ConfiguracionDashboardSchema,
  PORTADA_AJUSTE_MODOS,
  PortadaAjusteModoSchema
};

export interface MinisterioWebItemDto {
  id: string;
  nombre: string;
  descripcion: string;
  activo: boolean;
  esSensible: boolean;
  soloSiervos?: boolean;
  admiteSubgrupos?: boolean;
  configuracionPestanas?: ConfiguracionPestanasMinisterioDto | null;
  requiereSeguimiento?: boolean;
  nivelAccesoUsuario?: NivelAccesoMinisterioDto;
  colorAcento?: string;
  logoUrl?: string | null;
  titularId: string | null;
  encargadosIds?: string[];
  integrantesActivos: Array<{
    personaId: string;
    rolEnMinisterio: RolEnMinisterioDto;
    esEncargado?: boolean;
    esExcepcionAutorizada: boolean;
    fechaAsignacion: string;
  }>;
}

export interface UsuarioActivoItemDto {
  id: string;
  email: string;
  rol: RolSistema;
  activo?: boolean;
  esAncianoOPastor: boolean;
  verTodosMinisterios?: boolean;
  permisosMinisterios?: PermisoMinisterioUsuarioDto[];
}

export interface FamiliaConsultaItemDto {
  id: string;
  apellidoFamilia: string;
  notas: string | null;
  creadoEn: string;
  integrantes: Array<{
    personaId: string;
    nombreCompleto: string;
    rolFamiliar: RolFamiliarDto;
    estado: EstadoPersonaDto;
    edad: number | null;
    telefono: string;
  }>;
}

export interface DashboardWidgetsExtrasDto {
  misTareas: Array<{
    id: string;
    ministerioId: string;
    ministerioNombre: string;
    tituloEvento: string;
    fecha: string;
    estado: string;
  }>;
  asistenciaCelulas: {
    totalCelulas: number;
    alDiaEstaSemana: number;
    pendientesEstaSemana: number;
  };
  escuelaBiblica: Array<{
    id: string;
    ministerioId: string;
    nombre: string;
    ultimoTemaBiblico: string | null;
    ultimaFechaEncuentro: string | null;
  }>;
  alertasRecesos: Array<{
    id: string;
    titulo: string;
    fechaInicio: string;
    fechaFin: string | null;
    tipo: "RECESO" | "SUSPENSION";
  }>;
  sinServicioTotal: number | null;
  nuevosVisitantesSemana?: Array<{
    id: string;
    nombreCompleto: string;
    fechaVisita: string;
  }>;
  bautismosRecientes?: {
    total: number;
    items: Array<{
      id: string;
      nombreCompleto: string;
      fechaBautismo: string;
    }>;
  };
  proximosCumpleanosMinisterio?: Array<{
    id: string;
    nombreCompleto: string;
    fechaDiaMes: string;
  }>;
  celulasSinEncargado?: Array<{
    id: string;
    nombre: string;
    ministerioNombre: string;
  }>;
  espaciosReservadosHoy?: Array<{
    id: string;
    espacioNombre: string;
    titulo: string;
    horaInicio: string;
  }>;
  discipuladoEnCursoTotal?: number;
  misClasesEscuelaBiblica?: Array<{
    id: string;
    ministerioId: string;
    nombre: string;
    rol: string;
  }>;
  resumenFamilias?: {
    totalFamilias: number;
    sinFamiliaVinculada: number;
  };
  equiposConVacantes?: Array<{
    id: string;
    nombre: string;
    totalSiervos: number;
  }>;
  recordatoriosActasPendientes?: Array<{
    id: string;
    titulo: string;
    fecha: string;
  }>;
}

export interface DashboardResumenWebDto extends DashboardResumenOutput {
  alcance?: "GLOBAL" | "MINISTERIOS_ASIGNADOS";
  mostrarSeguimientos?: boolean;
  configuracionDashboard?: ConfiguracionDashboardDto | null;
  widgetsExtras?: DashboardWidgetsExtrasDto;
}

export interface DetalleMinisterioWebDto extends DetalleMinisterioOutput {
  nivelAccesoUsuario?: NivelAccesoMinisterioDto;
}

export interface AcompananteSeguimientoWebDto {
  usuarioId: string;
  nombre: string;
}

export interface BandejaSeguimientoWebItemDto
  extends BandejaSeguimientoItemDto {
  suscriptoPorMi?: boolean;
  acompanantes?: AcompananteSeguimientoWebDto[];
}

export interface ListarBandejaSeguimientoWebOutput {
  totalPendientes: number;
  totalDisponiblesParaTomar?: number;
  items: BandejaSeguimientoWebItemDto[];
}

export {
  ActualizarMaterialSchema,
  ActualizarSerieMaterialSchema,
  AlcanceMaterialSchema,
  AsignarMaterialMinisterioSchema,
  CambiarVisibilidadBibliotecaSchema,
  CategoriaBibliotecaSchema,
  CrearMaterialSchema,
  CrearSerieMaterialSchema,
  EstadoPublicacionMaterialSchema,
  FormatoMaterialSchema,
  TipoMaterialSchema,
  VisibilidadMaterialSchema
} from "@sami/contracts";

export type {
  ActualizarMaterialDto,
  ActualizarSerieMaterialDto,
  AlcanceMaterialDto,
  AsignarMaterialMinisterioDto,
  CambiarVisibilidadBibliotecaDto,
  CategoriaBibliotecaDto,
  CrearMaterialDto,
  CrearSerieMaterialDto,
  EstadoPublicacionMaterialDto,
  FormatoMaterialDto,
  MaterialItemDto,
  MaterialSerieAsignacionDto,
  MaterialSerieItemDto,
  MaterialUsuarioEstadoDto,
  MaterialUsuarioEstadoInputDto,
  VincularMaterialesCelulaDto,
  SerieMaterialDto,
  StorageAlertStateDto,
  StorageBucketMetricDto,
  StorageCategoryMetricDto,
  StorageFileCategoryDto,
  StorageHeavyFileDto,
  StorageMonitorResponseDto,
  EliminarArchivoHuerfanoInputDto,
  TipoMaterialDto,
  VisibilidadMaterialDto,
  RevertirAuditoriaDto,
  ModoEntregaAlertaAuditoriaDto,
  CategoriaAlertaAuditoriaDto,
  PreferenciasAlertasAuditoriaDto,
  ActualizarPreferenciasAlertasAuditoriaDto,
  CambioAuditoriaItemDto,
  AuditoriaSistemaItemDto,
  RevertirAuditoriaResponseDto,
  AppPresenciaDto,
  HeartbeatDto,
  UsuarioPresenciaActivaDto,
  PresenciaActivaResponseDto,
  EstadoPresenciaUsuarioDto
} from "@sami/contracts";

export {
  ECOSISTEMA_BASE_VERSION,
  ECOSISTEMA_CODENAME,
  ECOSISTEMA_VERSION,
  SAAC_VERSION_LABEL,
  SAMI_VERSION_LABEL,
  MaterialSerieAsignacionSchema,
  MaterialUsuarioEstadoSchema,
  VincularMaterialesCelulaSchema,
  StorageAlertStateSchema,
  StorageFileCategorySchema,
  StorageMonitorResponseSchema,
  EliminarArchivoHuerfanoSchema,
  RevertirAuditoriaSchema,
  ModoEntregaAlertaAuditoriaSchema,
  CategoriaAlertaAuditoriaSchema,
  PreferenciasAlertasAuditoriaSchema,
  ActualizarPreferenciasAlertasAuditoriaSchema,
  AppPresenciaSchema,
  HeartbeatSchema,
  UsuarioPresenciaActivaSchema,
  PresenciaActivaResponseSchema,
  EstadoPresenciaUsuarioSchema,
  ROLES_TURNO_SUGERIDOS,
  EstadoAsignacionTurnoSchema,
  CrearAsignacionTurnoSchema,
  ResponderTurnoSchema,
  ConflictoHorarioTurnoSchema,
  TurnoReunionItemSchema,
  MiProximoTurnoItemSchema,
  CopiarTurnosResultadoSchema,
  AmbitoAlertaAusenciaSchema,
  AccionAlertaAusenciaSchema,
  ConfigurarUmbralAusenciasSchema,
  GestionarAlertaAusenciaSchema,
  AlertaAusenciaItemSchema,
  AlertasAusenciasResponseSchema,
  FechaYmdSchema,
  TareaTurnoPlantillaSchema,
  CrearTareaTurnoPlantillaSchema,
  ActualizarTareaTurnoPlantillaSchema,
  GrupoTareasTurnoSchema,
  CrearGrupoTareasTurnoSchema,
  ActualizarGrupoTareasTurnoSchema,
  SuscribirGruposCronogramaSchema,
  DelegarGestionTurnosSchema,
  MaterializarOcurrenciaSchema,
  CrearTurnoOcurrenciaSchema,
  CopiarTurnosInputSchema,
  TareaRutinaConfigItemSchema,
  ConfigurarTareasRutinaSchema,
  TONALIDADES_MUSICALES,
  FormatoAcordesSchema,
  ModoDuplicadoImportacionSchema,
  EtiquetaCancionSchema,
  CrearCancionSchema,
  ActualizarCancionSchema,
  ImportarCancionItemSchema,
  ImportarCancionesLoteSchema,
  AgregarCancionReunionSchema,
  ActualizarCancionReunionSchema,
  ReordenarSetlistSchema,
  CANCIONERO_PDF_LOGO_IDS,
  CancioneroPdfLogoIdSchema,
  FormatoExportacionSetlistSchema,
  ModoExportacionPdfSchema,
  TIPOGRAFIAS_PDF,
  TipografiaPdfSchema,
  TAMANOS_FUENTE_PDF,
  TamanoFuentePdfSchema,
  HolyricsJsonImportStrategy,
  SamiUnificadoJsonImportStrategy,
  TranspositorAcordesService,
  detectarYParsearImportCanciones,
  esLineaDeAcordes,
  esTextoChordPro,
  calcularDeltaSemitonos,
  transponerTonalidad,
  transponerTexto,
  extraerSoloLetra,
  parsearLineaChordProSegmentos,
  normalizarTituloCancion,
  deduplicarEtiquetas
} from "@sami/contracts";

export type {
  EstadoAsignacionTurnoDto,
  CrearAsignacionTurnoDto,
  ResponderTurnoDto,
  ConflictoHorarioTurnoDto,
  TurnoReunionItemDto,
  MiProximoTurnoItemDto,
  CopiarTurnosResultadoDto,
  AmbitoAlertaAusenciaDto,
  AccionAlertaAusenciaDto,
  ConfigurarUmbralAusenciasDto,
  GestionarAlertaAusenciaDto,
  AlertaAusenciaItemDto,
  AlertasAusenciasResponseDto,
  TareaTurnoPlantillaDto,
  CrearTareaTurnoPlantillaDto,
  ActualizarTareaTurnoPlantillaDto,
  GrupoTareasTurnoDto,
  CrearGrupoTareasTurnoDto,
  ActualizarGrupoTareasTurnoDto,
  SuscribirGruposCronogramaDto,
  DelegarGestionTurnosDto,
  MaterializarOcurrenciaDto,
  CrearTurnoOcurrenciaDto,
  CopiarTurnosInputDto,
  TareaTurnosInstanciaDto,
  GrupoTurnosInstanciaDto,
  NotaDetalleReunionTurnoDto,
  DetalleTurnosReunionDto,
  TareaRutinaConfigItemDto,
  ConfigurarTareasRutinaDto,
  TareaEfectivaResumenMinisterioDto,
  GrupoResumenMinisterioEventoDto,
  EventoTurnosMinisterioResumenDto,
  DetalleTurnoPersonaResumenDto,
  CargaPersonaMinisterioResumenDto,
  MinisterioTurnosResumenResponseDto,
  FormatoAcordesDto,
  ModoDuplicadoImportacionDto,
  CrearCancionDto,
  ActualizarCancionDto,
  ImportarCancionItemDto,
  ImportarCancionesLoteDto,
  AgregarCancionReunionDto,
  ActualizarCancionReunionDto,
  ReordenarSetlistDto,
  CancionResumenDto,
  CancionDetalleDto,
  ListarCancionesResponseDto,
  ImportarCancionesLoteResponseDto,
  ReunionCancionItemDto,
  AgregarCancionReunionResponseDto,
  CancioneroPdfLogoIdDto,
  FormatoExportacionSetlistDto,
  ModoExportacionPdfDto,
  TipografiaPdfDto,
  TamanoFuentePdfDto,
  CancionImportItem,
  CancionImportParseResult,
  FormatoOrigenImportCancion,
  TipoNotificacionUsuarioDto,
  AlcanceNotificacionPastoralDto,
  EnviarNotificacionPastoralDto,
  TurnoPendienteBandejaDto,
  CelulaPendienteAsistenciaBandejaDto,
  NotificacionPersistidaItemDto,
  RecordatorioEnVivoItemDto,
  ContadoresBandejaNotificacionesDto,
  BandejaNotificacionesDto,
  EnviarNotificacionPastoralResponseDto
} from "@sami/contracts";

export {
  TipoNotificacionUsuarioSchema,
  AlcanceNotificacionPastoralSchema,
  EnlaceRutaInternaSeguraSchema,
  EnviarNotificacionPastoralSchema,
  EstadoDiaLecturaSchema,
  ReadingPlanModeSchema,
  EstadoCicloPlanLecturaSchema,
  ActualizarProgresoLecturaSchema,
  ActualizarPreferenciaLecturaSchema,
  UrlHttpsSeguraSchema,
  validarUrlHttpsSegura,
  HorarioHabitualIglesiaSchema,
  InfoPortalIglesiaSchema,
  CrearAnuncioIglesiaSchema,
  ActualizarAnuncioIglesiaSchema,
  CrearContactoIglesiaSchema,
  ActualizarContactoIglesiaSchema,
  CtaTipoAnuncioSchema,
  TipoObjetivoSuscripcionPortalSchema,
  ActualizarSuscripcionAgendaPortalSchema,
  TipoSolicitudAcompanamientoSchema,
  PreferenciaContactoAcompanamientoSchema,
  EstadoSolicitudAcompanamientoSchema,
  CrearSolicitudAcompanamientoSchema,
  ActualizarEstadoSolicitudAcompanamientoSchema
} from "@sami/contracts";

export type {
  EstadoDiaLecturaDto,
  ReadingPlanModeDto,
  EstadoCicloPlanLecturaDto,
  ActualizarProgresoLecturaDto,
  ActualizarPreferenciaLecturaDto,
  ProgresoDiaLecturaDto,
  LecturaDiaItemDto,
  PlanLecturaEstadisticasDto,
  PlanLecturaPreferenciaDto,
  PlanLecturaResumenResponseDto,
  PlanLecturaMesResponseDto,
  ActualizarProgresoLecturaResponseDto,
  HorarioHabitualIglesiaDto,
  InfoPortalIglesiaDto,
  CrearAnuncioIglesiaDto,
  ActualizarAnuncioIglesiaDto,
  AnuncioIglesiaDto,
  CtaTipoAnuncioDto,
  CrearContactoIglesiaDto,
  ActualizarContactoIglesiaDto,
  ContactoIglesiaDto,
  EstadoHorarioPortalDto,
  CronogramaPublicoPortalDto,
  HorarioSincronizadoPortalDto,
  TipoObjetivoSuscripcionPortalDto,
  ActualizarSuscripcionAgendaPortalDto,
  ObjetivoSuscripcionAgendaPortalDto,
  PortalSuscripcionesResponseDto,
  PortalActividadPublicaDto,
  PortalInicioResponseDto,
  PortalAgendaResponseDto,
  PortalInfoResponseDto,
  TipoSolicitudAcompanamientoDto,
  PreferenciaContactoAcompanamientoDto,
  EstadoSolicitudAcompanamientoDto,
  CrearSolicitudAcompanamientoDto,
  ActualizarEstadoSolicitudAcompanamientoDto,
  MiSolicitudAcompanamientoDto,
  SolicitudAcompanamientoPastoralDto
} from "@sami/contracts";
