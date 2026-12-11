import {
  AccesoActivoNotaDto,
  AsignarAMinisterioOutput,
  AsignarAMinisterioSchema,
  AuditoriaConfidencialItemDto,
  AuthResponseDto,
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
  DashboardResumenOutput,
  EstadoInvitacionDto,
  EstadoPersonaDto,
  EstadoPersonaSchema,
  EstadoVinculacionDto,
  FormatoReporteExportableDto,
  InicializarIglesiaSchema,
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
  RolSistema,
  SolicitarCodigoRegistroSchema,
  TipoIncorporacionDto,
  TipoReporteExportableDto,
  UsuarioPerfilDto,
  VerificarCodigoYCrearUsuarioSchema
} from "@sami/contracts";

export {
  AsignarAMinisterioSchema,
  BusquedaGlobalQuerySchema,
  CompartirNotaPastoralSchema,
  CrearInvitacionSchema,
  CrearMinisterioSchema,
  CrearNotaConfidencialSchema,
  EstadoPersonaSchema,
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
  AsignarAMinisterioOutput,
  AuditoriaConfidencialItemDto,
  AuthResponseDto,
  BandejaSeguimientoItemDto,
  BusquedaGlobalResponseDto,
  CanalContactoOperativoDto,
  CategoriaNotaConfidencialDto,
  CompartirNotaPastoralOutput,
  ConsultarNotasConfidencialesPersonaOutput,
  CrearNotaConfidencialOutput,
  CumpleaneroDelMesDto,
  DashboardResumenOutput,
  EstadoInvitacionDto,
  EstadoPersonaDto,
  EstadoVinculacionDto,
  FormatoReporteExportableDto,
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
