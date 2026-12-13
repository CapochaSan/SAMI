import {
  AccesoActivoNotaDto,
  AccesoNotaCelulaDto,
  ActualizarCelulaSchema,
  ActualizarCronogramaDto,
  ActualizarCronogramaSchema,
  ActualizarEncuentroCelulaSchema,
  ActualizarMinisterioDto,
  ActualizarMinisterioSchema,
  ActualizarNotaReunionDto,
  ActualizarNotaReunionSchema,
  ActualizarPermisosUsuarioDto,
  ActualizarPermisosUsuarioSchema,
  ActualizarPersonaDto,
  ActualizarPersonaSchema,
  ActualizarReunionAgendaDto,
  ActualizarReunionAgendaSchema,
  ActualizarRolUsuarioSchema,
  ActualizarTipoTareaMinisterioSchema,
  AgregarIntegrantesCelulaSchema,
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
  CambiarEstadoUsuarioSchema,
  CanalContactoOperativoDto,
  CategoriaNotaConfidencialDto,
  CelulaDetalleDto,
  CelulaResumenDto,
  CompartirNotaCelulaSchema,
  CompartirNotaPastoralOutput,
  CompartirNotaPastoralSchema,
  ConsultarNotasConfidencialesPersonaOutput,
  CrearAsignacionTareaSchema,
  CrearCelulaSchema,
  CrearCronogramaDto,
  CrearCronogramaSchema,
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
  RegistrarVisitanteOutput,
  RegistrarVisitanteSchema,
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
  TipoIncorporacionDto,
  TipoReporteExportableDto,
  TipoSeguimientoCelulaDto,
  TipoTareaMinisterioDto,
  UsuarioPerfilDto,
  VerificarCodigoYCrearUsuarioSchema
} from "@sami/contracts";

export {
  ActualizarCelulaSchema,
  ActualizarCronogramaSchema,
  ActualizarEncuentroCelulaSchema,
  ActualizarMinisterioSchema,
  ActualizarNotaReunionSchema,
  ActualizarPermisosUsuarioSchema,
  ActualizarPersonaSchema,
  ActualizarReunionAgendaSchema,
  ActualizarRolUsuarioSchema,
  ActualizarTipoTareaMinisterioSchema,
  AgregarIntegrantesCelulaSchema,
  AsignarAMinisterioSchema,
  AvanzarEtapaPersonaSchema,
  BusquedaGlobalQuerySchema,
  CambiarEstadoUsuarioSchema,
  CompartirNotaCelulaSchema,
  CompartirNotaPastoralSchema,
  CrearAsignacionTareaSchema,
  CrearCelulaSchema,
  CrearCronogramaSchema,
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
  RegistrarVisitanteSchema,
  ResetearPasswordUsuarioSchema,
  RevocarAccesoNotaCelulaSchema,
  RolSistema,
  SolicitarCodigoRegistroSchema,
  SuscribirMinisterioCronogramaSchema,
  VerificarCodigoYCrearUsuarioSchema
};

export type {
  AccesoActivoNotaDto,
  ActualizarCronogramaDto,
  ActualizarMinisterioDto,
  ActualizarNotaReunionDto,
  ActualizarPermisosUsuarioDto,
  ActualizarPersonaDto,
  ActualizarReunionAgendaDto,
  AsignacionMasivaMinisterioOutput,
  AsignarAMinisterioOutput,
  AuditoriaConfidencialItemDto,
  AuthResponseDto,
  AvanzarEtapaPersonaDto,
  BandejaSeguimientoItemDto,
  BusquedaGlobalResponseDto,
  CalendarioAgendaResponseDto,
  CanalContactoOperativoDto,
  CategoriaNotaConfidencialDto,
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
  LoginRequestDto,
  NivelAccesoMinisterioDto,
  NotaConfidencialVisibleDto,
  PermisoMinisterioUsuarioDto,
  ProcesarRecordatoriosCumpleanosOutput,
  PromoverAMiembroOutput,
  RegistrarContactoOperativoOutput,
  RegistrarMiembroDirectoOutput,
  RegistrarVisitanteOutput,
  ReportesCongregacionalesResponseDto,
  ResultadoBusquedaMinisterioDto,
  ResultadoBusquedaPersonaDto,
  RevocarAccesoNotaPastoralOutput,
  RolEnMinisterioDto,
  RolFamiliarDto,
  SexoDto,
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
  telefono: string | null;
  email: string | null;
  fechaVisita: string | null;
  fechaNacimiento: string | null;
  sexo?: SexoDto | null;
  estadoCivil?: EstadoCivilDto | null;
  edad: number | null;
  categoriaEtaria: string | null;
  estado: EstadoPersonaDto;
  estadoPrevio: EstadoPersonaDto | null;
  fechaBautismo: string | null;
  bautismoAprobadoPorId: string | null;
  tipoIncorporacion: TipoIncorporacionDto | null;
  iglesiaOrigen: string | null;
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
  grupoFamiliar?: GrupoFamiliarDetalleDto | null;
  asignacionesMinisterio: AsignacionMinisterioPersonaDto[];
  celulas?: Array<PersonaCelulaResumenDto & { colorAcento?: string }>;
  usuarioVinculado?: {
    id: string;
    email: string;
    rol: string;
    activo: boolean;
  } | null;
  seguimientosOperativos: SeguimientoOperativoItemDto[];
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
  TipoTareaMinisterioDto
};

export interface MinisterioWebItemDto {
  id: string;
  nombre: string;
  descripcion: string;
  activo: boolean;
  esSensible: boolean;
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

export interface DashboardResumenWebDto extends DashboardResumenOutput {
  alcance?: "GLOBAL" | "MINISTERIOS_ASIGNADOS";
  mostrarSeguimientos?: boolean;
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
