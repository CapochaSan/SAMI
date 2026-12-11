import {
  AccesoActivoNotaDto,
  ActualizarCronogramaDto,
  ActualizarCronogramaSchema,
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
  AsignacionMasivaMinisterioOutput,
  AsignarAMinisterioOutput,
  AsignarAMinisterioSchema,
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
  CompartirNotaPastoralOutput,
  CompartirNotaPastoralSchema,
  ConsultarNotasConfidencialesPersonaOutput,
  CrearCronogramaDto,
  CrearCronogramaSchema,
  CrearInvitacionSchema,
  CrearMinisterioSchema,
  CrearNotaConfidencialOutput,
  CrearNotaConfidencialSchema,
  CrearNotaReunionDto,
  CrearNotaReunionSchema,
  CrearReunionAgendaDto,
  CrearReunionAgendaSchema,
  CronogramaActividadDto,
  CumpleaneroDelMesDto,
  CumpleaneroMinisterioDto,
  DashboardResumenOutput,
  DetalleMinisterioOutput,
  EliminarPersonaPorErrorSchema,
  EstadoCivilDto,
  EstadoEventoAgendaDto,
  EstadoInvitacionDto,
  EstadoPersonaDto,
  EstadoPersonaSchema,
  EstadoVinculacionDto,
  FormatoReporteExportableDto,
  FrecuenciaCronogramaDto,
  GestionarFamiliaDto,
  GestionarFamiliaSchema,
  GrupoFamiliarDetalleDto,
  ImportarPersonasLoteDto,
  ImportarPersonasLoteOutput,
  ImportarPersonasLoteSchema,
  InicializarIglesiaSchema,
  IntegranteDetalleMinisterioDto,
  IntegranteFamiliaDetalleDto,
  InvitacionResumenDto,
  ListarBandejaSeguimientoOutput,
  ListarNotasConfidencialesUsuarioOutput,
  LoginRequestDto,
  LoginRequestSchema,
  NivelAccesoMinisterioDto,
  NotaConfidencialVisibleDto,
  NotaReunionDto,
  OcurrenciaCalendarioDto,
  PermisoMinisterioUsuarioDto,
  ProcesarRecordatoriosCumpleanosOutput,
  PromoverAMiembroOutput,
  PromoverAMiembroSchema,
  RegistrarContactoOperativoOutput,
  RegistrarMiembroDirectoOutput,
  RegistrarMiembroDirectoSchema,
  RegistrarVisitanteOutput,
  RegistrarVisitanteSchema,
  ReportesCongregacionalesResponseDto,
  ResetearPasswordUsuarioSchema,
  ResultadoBusquedaMinisterioDto,
  ResultadoBusquedaPersonaDto,
  ReunionAgendaDto,
  RevocarAccesoNotaPastoralOutput,
  RolEnMinisterioDto,
  RolFamiliarDto,
  RolSistema,
  SexoDto,
  SolicitarCodigoRegistroSchema,
  SuscribirMinisterioCronogramaDto,
  SuscribirMinisterioCronogramaSchema,
  SuscripcionCronogramaDto,
  TipoEventoAgendaDto,
  TipoIncorporacionDto,
  TipoReporteExportableDto,
  UsuarioPerfilDto,
  VerificarCodigoYCrearUsuarioSchema
} from "@sami/contracts";

export {
  ActualizarCronogramaSchema,
  ActualizarMinisterioSchema,
  ActualizarNotaReunionSchema,
  ActualizarPermisosUsuarioSchema,
  ActualizarPersonaSchema,
  ActualizarReunionAgendaSchema,
  ActualizarRolUsuarioSchema,
  AsignarAMinisterioSchema,
  AvanzarEtapaPersonaSchema,
  BusquedaGlobalQuerySchema,
  CambiarEstadoUsuarioSchema,
  CompartirNotaPastoralSchema,
  CrearCronogramaSchema,
  CrearInvitacionSchema,
  CrearMinisterioSchema,
  CrearNotaConfidencialSchema,
  CrearNotaReunionSchema,
  CrearReunionAgendaSchema,
  EliminarPersonaPorErrorSchema,
  EstadoPersonaSchema,
  GestionarFamiliaSchema,
  ImportarPersonasLoteSchema,
  InicializarIglesiaSchema,
  LoginRequestSchema,
  PromoverAMiembroSchema,
  RegistrarMiembroDirectoSchema,
  RegistrarVisitanteSchema,
  ResetearPasswordUsuarioSchema,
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
  seguimientosOperativos: SeguimientoOperativoItemDto[];
}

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
  integrantesActivos: Array<{
    personaId: string;
    rolEnMinisterio: RolEnMinisterioDto;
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
