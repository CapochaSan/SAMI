import {
  AuthResponseDto,
  DashboardResumenOutput,
  EstadoPersonaDto,
  ListarBandejaSeguimientoOutput,
  LoginRequestDto,
  PersonaDetalleDto,
  PersonaListaItemDto,
  PromoverAMiembroOutput,
  TipoIncorporacionDto,
  UsuarioPerfilDto
} from "../contracts";
import { webApiRequest } from "./http-client";

export interface PromoverMiembroWebPayload {
  tipoIncorporacion: TipoIncorporacionDto;
  fechaBautismo: string;
  iglesiaOrigen?: string | null;
  notaPastoral: string;
}

export const samiWebApi = {
  login(payload: LoginRequestDto): Promise<AuthResponseDto> {
    return webApiRequest<AuthResponseDto>("/auth/login", {
      method: "POST",
      body: payload,
      requireAuth: false
    });
  },

  obtenerPerfil(): Promise<UsuarioPerfilDto> {
    return webApiRequest<UsuarioPerfilDto>("/auth/me", {
      method: "GET",
      requireAuth: true
    });
  },

  obtenerResumenDashboard(): Promise<DashboardResumenOutput> {
    return webApiRequest<DashboardResumenOutput>("/dashboard/resumen", {
      method: "GET",
      requireAuth: true
    });
  },

  listarPersonas(filtros?: {
    estado?: EstadoPersonaDto | "";
    q?: string;
  }): Promise<{ total: number; items: PersonaListaItemDto[] }> {
    const params = new URLSearchParams();
    if (filtros?.estado) params.set("estado", filtros.estado);
    if (filtros?.q && filtros.q.trim().length > 0) {
      params.set("q", filtros.q.trim());
    }
    const qs = params.toString();
    return webApiRequest<{ total: number; items: PersonaListaItemDto[] }>(
      `/personas${qs ? `?${qs}` : ""}`,
      { method: "GET", requireAuth: true }
    );
  },

  obtenerPersonaDetalle(id: string): Promise<PersonaDetalleDto> {
    return webApiRequest<PersonaDetalleDto>(`/personas/${id}`, {
      method: "GET",
      requireAuth: true
    });
  },

  promoverAMiembro(
    personaId: string,
    payload: PromoverMiembroWebPayload
  ): Promise<PromoverAMiembroOutput> {
    return webApiRequest<PromoverAMiembroOutput>(
      `/personas/${personaId}/promover-miembro`,
      {
        method: "PATCH",
        body: payload,
        requireAuth: true
      }
    );
  },

  listarBandejaSeguimiento(): Promise<ListarBandejaSeguimientoOutput> {
    return webApiRequest<ListarBandejaSeguimientoOutput>(
      "/seguimientos/bandeja",
      {
        method: "GET",
        requireAuth: true
      }
    );
  }
};
