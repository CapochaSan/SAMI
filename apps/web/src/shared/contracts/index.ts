import {
  AccesoActivoNotaDto,
  ActualizarCronogramaDto,
  ActualizarCronogramaSchema,
  ActualizarMinisterioDto,
  ActualizarMinisterioSchema,
  ActualizarNotaReunionDto,
  ActualizarNotaReunionSchema,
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
  InicializarIglesiaSchema,
  IntegranteDetalleMinisterioDto,
  IntegranteFamiliaDetalleDto,
  InvitacionResumenDto,
  ListarBandejaSeguimientoOutput,
  ListarNotasConfidencialesUsuarioOutput,
  LoginRequestDto,
  LoginRequestSchema,
  NotaConfidencialVisibleDto,
  NotaReunionDto,
  OcurrenciaCalendarioDto,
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
  IntegranteDetalleMinisterioDto,
  IntegranteFamiliaDetalleDto,
  InvitacionResumenDto,
  ListarBandejaSeguimientoOutput,
  ListarNotasConfidencialesUsuarioOutput,
  LoginRequestDto,
  NotaConfidencialVisibleDto,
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

export const PromoverFormWebSchema = PromoverAMiembroSchema._def.schema.pick({
  tipoIncorporacion: true,
  fechaBautismo: true,
  iglesiaOrigen: true,
  notaPastoral: true
}).superRefine((datos, ctx) => {
  if (
    datos.tipoIncorporacion === "TRASLADO_CERTIFICADO" &&
    (!datos.iglesiaOrigen || datos.iglesiaOrigen.trim().length === 0)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["iglesiaOrigen"],
      message:
        "Cuando la incorporación es por traslado certificado, debés indicar el nombre de la iglesia de origen."
    });
  }
});

export interface PersonaListaItemDto {
  id: string;
  nombre: string;
  apellido: string;
  nombreCompleto: string;
  telefono: string;
  email: string | null;
  fechaVisita: string;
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
}

export interface AsignacionMinisterioPersonaDto {
  ministerioId: string;
  ministerioNombre: string;
  esSensible: boolean;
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
  esAncianoOPastor: boolean;
}
