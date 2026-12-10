import {
  AuthResponseDto,
  CanalContactoOperativoDto,
  ListarBandejaSeguimientoOutput,
  LoginRequestDto,
  RegistrarContactoOperativoOutput,
  RegistrarVisitanteOutput,
  UsuarioPerfilDto
} from "../contracts";
import { apiRequest } from "./http-client";

export interface RegistrarVisitantePayload {
  nombre: string;
  apellido: string;
  telefono: string;
  fechaVisita: string;
  email?: string | null;
  notaVisita?: string;
}

export interface RegistrarContactoPayload {
  personaId: string;
  seguimientoPendienteId?: string | null;
  canalContacto: CanalContactoOperativoDto;
  nota: string;
  confirmarAsistenteRecurrente: boolean;
}

export const samiApi = {
  login(payload: LoginRequestDto): Promise<AuthResponseDto> {
    return apiRequest<AuthResponseDto>("/auth/login", {
      method: "POST",
      body: payload,
      requireAuth: false
    });
  },

  obtenerPerfil(): Promise<UsuarioPerfilDto> {
    return apiRequest<UsuarioPerfilDto>("/auth/me", {
      method: "GET",
      requireAuth: true
    });
  },

  registrarVisitante(
    payload: RegistrarVisitantePayload
  ): Promise<RegistrarVisitanteOutput> {
    return apiRequest<RegistrarVisitanteOutput>("/personas/visitantes", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  listarBandejaSeguimiento(): Promise<ListarBandejaSeguimientoOutput> {
    return apiRequest<ListarBandejaSeguimientoOutput>("/seguimientos/bandeja", {
      method: "GET",
      requireAuth: true
    });
  },

  registrarContactoOperativo(
    payload: RegistrarContactoPayload
  ): Promise<RegistrarContactoOperativoOutput> {
    return apiRequest<RegistrarContactoOperativoOutput>(
      "/seguimientos/contacto",
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
    );
  }
};
