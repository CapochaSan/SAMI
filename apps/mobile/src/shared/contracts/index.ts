import {
  AceptarConfidencialidadDto,
  ArchivarNotasLoteDto,
  AuthResponseDto,
  BandejaSeguimientoItemDto,
  CanalContactoOperativoDto,
  CategoriaNotaConfidencialDto,
  CategoriaNotaConfidencialSchema,
  CelulaDetalleDto,
  CelulaResumenDto,
  CompartirLoteNotasConfidencialesDto,
  CrearEncuentroCelulaDto,
  CrearEncuentroSubgrupoDto,
  CrearNotaConfidencialOutput,
  EncuentroCelulaResumenDto,
  EncuentroSubgrupoDto,
  FiltrosConsejeriaQueryDto,
  IntegranteCelulaDto,
  IntegranteSubgrupoDto,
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
  SubgrupoDetalleDto,
  SubgrupoResumenDto,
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
  CelulaDetalleDto,
  CelulaResumenDto,
  CompartirLoteNotasConfidencialesDto,
  CrearEncuentroCelulaDto,
  CrearEncuentroSubgrupoDto,
  CrearNotaConfidencialOutput,
  EncuentroCelulaResumenDto,
  EncuentroSubgrupoDto,
  FiltrosConsejeriaQueryDto,
  IntegranteCelulaDto,
  IntegranteSubgrupoDto,
  ListarBandejaSeguimientoOutput,
  ListarNotasConfidencialesUsuarioOutput,
  LoginRequestDto,
  NotaConfidencialVisibleDto,
  RegistrarContactoOperativoOutput,
  RegistrarVisitanteOutput,
  ReglaComparticionResumenDto,
  RevocarReglaComparticionDto,
  SubgrupoDetalleDto,
  SubgrupoResumenDto,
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
  descripcion?: string;
  colorAcento?: string;
  admiteSubgrupos?: boolean;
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
