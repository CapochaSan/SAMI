import {
  AceptarConfidencialidadDto,
  ActualizarAsignacionTareaDto,
  ArchivarNotasLoteDto,
  AsignacionTareaMinisterioDto,
  AuthResponseDto,
  BandejaSeguimientoItemDto,
  CalendarioAgendaResponseDto,
  CanalContactoOperativoDto,
  CategoriaNotaConfidencialDto,
  CategoriaNotaConfidencialSchema,
  CelulaDetalleDto,
  CelulaResumenDto,
  CompartirLoteNotasConfidencialesDto,
  CrearEncuentroCelulaDto,
  CrearEncuentroSubgrupoDto,
  CrearNotaConfidencialOutput,
  CronogramaActividadDto,
  EncuentroCelulaResumenDto,
  EncuentroSubgrupoDto,
  EstadoAsignacionTareaDto,
  FiltrosConsejeriaQueryDto,
  IntegranteCelulaDto,
  IntegranteSubgrupoDto,
  ListarBandejaSeguimientoOutput,
  ListarNotasConfidencialesUsuarioOutput,
  LoginRequestDto,
  LoginRequestSchema,
  NotaConfidencialVisibleDto,
  OcurrenciaCalendarioDto,
  PeriodoRecesoDto,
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
  ActualizarAsignacionTareaDto,
  ArchivarNotasLoteDto,
  AsignacionTareaMinisterioDto,
  AuthResponseDto,
  BandejaSeguimientoItemDto,
  CalendarioAgendaResponseDto,
  CanalContactoOperativoDto,
  CategoriaNotaConfidencialDto,
  CelulaDetalleDto,
  CelulaResumenDto,
  CompartirLoteNotasConfidencialesDto,
  CrearEncuentroCelulaDto,
  CrearEncuentroSubgrupoDto,
  CrearNotaConfidencialOutput,
  CronogramaActividadDto,
  EncuentroCelulaResumenDto,
  EncuentroSubgrupoDto,
  EstadoAsignacionTareaDto,
  FiltrosConsejeriaQueryDto,
  IntegranteCelulaDto,
  IntegranteSubgrupoDto,
  ListarBandejaSeguimientoOutput,
  ListarNotasConfidencialesUsuarioOutput,
  LoginRequestDto,
  NotaConfidencialVisibleDto,
  OcurrenciaCalendarioDto,
  PeriodoRecesoDto,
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

export interface IcsTokenResponseDto {
  token: string;
  url: string;
}
