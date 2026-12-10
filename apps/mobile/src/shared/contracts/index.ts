import {
  AuthResponseDto,
  BandejaSeguimientoItemDto,
  CanalContactoOperativoDto,
  ListarBandejaSeguimientoOutput,
  LoginRequestDto,
  LoginRequestSchema,
  RegistrarContactoOperativoOutput,
  RegistrarContactoOperativoSchema,
  RegistrarVisitanteOutput,
  RegistrarVisitanteSchema,
  RolSistema,
  UsuarioPerfilDto
} from "@sami/contracts";

export {
  LoginRequestSchema,
  RegistrarContactoOperativoSchema,
  RegistrarVisitanteSchema,
  RolSistema
};

export type {
  AuthResponseDto,
  BandejaSeguimientoItemDto,
  CanalContactoOperativoDto,
  ListarBandejaSeguimientoOutput,
  LoginRequestDto,
  RegistrarContactoOperativoOutput,
  RegistrarVisitanteOutput,
  UsuarioPerfilDto
};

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
