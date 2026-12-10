import {
  AuthResponseDto,
  CumpleaneroDelMesDto,
  DashboardResumenOutput,
  EstadoPersonaDto,
  EstadoPersonaSchema,
  ListarBandejaSeguimientoOutput,
  LoginRequestDto,
  LoginRequestSchema,
  PromoverAMiembroOutput,
  PromoverAMiembroSchema,
  RolSistema,
  TipoIncorporacionDto,
  UsuarioPerfilDto
} from "@sami/contracts";

export {
  EstadoPersonaSchema,
  LoginRequestSchema,
  PromoverAMiembroSchema,
  RolSistema
};

export type {
  AuthResponseDto,
  CumpleaneroDelMesDto,
  DashboardResumenOutput,
  EstadoPersonaDto,
  ListarBandejaSeguimientoOutput,
  LoginRequestDto,
  PromoverAMiembroOutput,
  TipoIncorporacionDto,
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
