import {
  AccesoActivoNotaDto,
  ActualizarMinisterioDto,
  ActualizarMinisterioSchema,
  ActualizarPersonaDto,
  ActualizarPersonaSchema,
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
  CanalContactoOperativoDto,
  CategoriaNotaConfidencialDto,
  CompartirNotaPastoralOutput,
  CompartirNotaPastoralSchema,
  ConsultarNotasConfidencialesPersonaOutput,
  CrearInvitacionSchema,
  CrearMinisterioSchema,
  CrearNotaConfidencialOutput,
  CrearNotaConfidencialSchema,
  CumpleaneroDelMesDto,
  CumpleaneroMinisterioDto,
  DashboardResumenOutput,
  DetalleMinisterioOutput,
  EstadoCivilDto,
  EstadoInvitacionDto,
  EstadoPersonaDto,
  EstadoPersonaSchema,
  EstadoVinculacionDto,
  FormatoReporteExportableDto,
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
  ProcesarRecordatoriosCumpleanosOutput,
  PromoverAMiembroOutput,
  PromoverAMiembroSchema,
  RegistrarContactoOperativoOutput,
  RegistrarVisitanteOutput,
  RegistrarVisitanteSchema,
  ReportesCongregacionalesResponseDto,
  ResultadoBusquedaMinisterioDto,
  ResultadoBusquedaPersonaDto,
  RevocarAccesoNotaPastoralOutput,
  RolEnMinisterioDto,
  RolFamiliarDto,
  RolSistema,
  SexoDto,
  SolicitarCodigoRegistroSchema,
  TipoIncorporacionDto,
  TipoReporteExportableDto,
  UsuarioPerfilDto,
  VerificarCodigoYCrearUsuarioSchema
} from "@sami/contracts";

export {
  ActualizarMinisterioSchema,
  ActualizarPersonaSchema,
  AsignarAMinisterioSchema,
  AvanzarEtapaPersonaSchema,
  BusquedaGlobalQuerySchema,
  CompartirNotaPastoralSchema,
  CrearInvitacionSchema,
  CrearMinisterioSchema,
  CrearNotaConfidencialSchema,
  EstadoPersonaSchema,
  GestionarFamiliaSchema,
  InicializarIglesiaSchema,
  LoginRequestSchema,
  PromoverAMiembroSchema,
  RegistrarVisitanteSchema,
  RolSistema,
  SolicitarCodigoRegistroSchema,
  VerificarCodigoYCrearUsuarioSchema
};

export type {
  AccesoActivoNotaDto,
  ActualizarMinisterioDto,
  ActualizarPersonaDto,
  AsignacionMasivaMinisterioOutput,
  AsignarAMinisterioOutput,
  AuditoriaConfidencialItemDto,
  AuthResponseDto,
  AvanzarEtapaPersonaDto,
  BandejaSeguimientoItemDto,
  BusquedaGlobalResponseDto,
  CanalContactoOperativoDto,
  CategoriaNotaConfidencialDto,
  CompartirNotaPastoralOutput,
  ConsultarNotasConfidencialesPersonaOutput,
  CrearNotaConfidencialOutput,
  CumpleaneroDelMesDto,
  CumpleaneroMinisterioDto,
  DashboardResumenOutput,
  DetalleMinisterioOutput,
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
