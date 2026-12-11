import {
  CategoriaEtariaDto,
  EstadoCivilDto,
  EstadoPersonaDto,
  SexoDto,
  TipoSeguimientoDto
} from "./schemas/persona.schemas";

export interface PersonaDto {
  id: string;
  nombre: string;
  apellido: string;
  nombreCompleto: string;
  telefono: string;
  email: string | null;
  fechaVisita: string;
  fechaNacimiento: string | null;
  sexo: SexoDto | null;
  estadoCivil: EstadoCivilDto | null;
  edad: number | null;
  categoriaEtaria: CategoriaEtariaDto | null;
  estado: EstadoPersonaDto;
  estadoPrevio: EstadoPersonaDto | null;
  fechaBautismo: string | null;
  bautismoAprobadoPorId: string | null;
}

export interface SeguimientoDto {
  id: string;
  personaId: string;
  tipo: TipoSeguimientoDto;
  fecha: string;
  autorId: string;
  nota: string;
  estadoAnterior: EstadoPersonaDto | null;
  estadoNuevo: EstadoPersonaDto | null;
  completado: boolean;
  fechaCompletado: string | null;
}

export interface MinisterioDto {
  id: string;
  nombre: string;
  descripcion: string;
  activo: boolean;
  titularId: string | null;
  titularEsExcepcionAdmin: boolean;
  excepcionAprobadaPorAdminId: string | null;
  excepcionMotivo: string | null;
}

export interface ApiErrorResponseDto {
  codigo: string;
  mensaje: string;
  detalles?: Record<string, unknown>;
  erroresCampo?: Record<string, string[]>;
}
