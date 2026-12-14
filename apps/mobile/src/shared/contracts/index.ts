import {
  AceptarConfidencialidadDto,
  ArchivarNotasLoteDto,
  AuthResponseDto,
  BandejaSeguimientoItemDto,
  CanalContactoOperativoDto,
  CategoriaNotaConfidencialDto,
  CategoriaNotaConfidencialSchema,
  CompartirLoteNotasConfidencialesDto,
  CrearNotaConfidencialOutput,
  FiltrosConsejeriaQueryDto,
  ListarBandejaSeguimientoOutput,
  ListarNotasConfidencialesUsuarioOutput,
  LoginRequestDto,
  LoginRequestSchema,
  NotaConfidencialVisibleDto,
  RegistrarContactoOperativoOutput,
  RegistrarContactoOperativoSchema,
  RegistrarVisitanteOutput,
  RegistrarVisitanteSchema,
  ReglaComparticionResumenDto,
  RevocarReglaComparticionDto,
  RolSistema,
  TipoAlcanceComparticionDto,
  UsuarioPerfilDto
} from "@sami/contracts";

export {
  CategoriaNotaConfidencialSchema,
  LoginRequestSchema,
  RegistrarContactoOperativoSchema,
  RegistrarVisitanteSchema,
  RolSistema
};

export type {
  AceptarConfidencialidadDto,
  ArchivarNotasLoteDto,
  AuthResponseDto,
  BandejaSeguimientoItemDto,
  CanalContactoOperativoDto,
  CategoriaNotaConfidencialDto,
  CompartirLoteNotasConfidencialesDto,
  CrearNotaConfidencialOutput,
  FiltrosConsejeriaQueryDto,
  ListarBandejaSeguimientoOutput,
  ListarNotasConfidencialesUsuarioOutput,
  LoginRequestDto,
  NotaConfidencialVisibleDto,
  RegistrarContactoOperativoOutput,
  RegistrarVisitanteOutput,
  ReglaComparticionResumenDto,
  RevocarReglaComparticionDto,
  TipoAlcanceComparticionDto,
  UsuarioPerfilDto
};

export interface PersonaResumenMobileDto {
  id: string;
  nombreCompleto: string;
  telefono: string | null;
}

export interface MinisterioResumenMobileDto {
  id: string;
  nombre: string;
}

export interface UsuarioActivoMobileDto {
  id: string;
  email: string;
  nombreCompleto: string;
  rol: RolSistema;
  esAncianoOPastor: boolean;
}

export const RecepcionFormSchema = RegistrarVisitanteSchema.pick({
  nombre: true,
  apellido: true,
  telefono: true,
  email: true,
  notaVisita: true
});

export const ContactoFormSchema = RegistrarContactoOperativoSchema.pick({
  canalContacto: true,
  nota: true,
  confirmarAsistenteRecurrente: true
});

export interface ApiHttpErrorPayload {
  statusCode: number;
  message: string;
  detail?: string;
  codigo?: string;
}
