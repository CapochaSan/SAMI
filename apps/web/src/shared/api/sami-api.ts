import {
  AsignarAMinisterioOutput,
  AuditoriaConfidencialItemDto,
  AuthResponseDto,
  BusquedaGlobalResponseDto,
  CanalContactoOperativoDto,
  CategoriaNotaConfidencialDto,
  CompartirNotaPastoralOutput,
  ConsultarNotasConfidencialesPersonaOutput,
  CrearNotaConfidencialOutput,
  DashboardResumenOutput,
  EstadoPersonaDto,
  ListarBandejaSeguimientoOutput,
  ListarNotasConfidencialesUsuarioOutput,
  LoginRequestDto,
  MinisterioWebItemDto,
  PersonaDetalleDto,
  PersonaListaItemDto,
  ProcesarRecordatoriosCumpleanosOutput,
  PromoverAMiembroOutput,
  RegistrarContactoOperativoOutput,
  RegistrarVisitanteOutput,
  RevocarAccesoNotaPastoralOutput,
  RolEnMinisterioDto,
  TipoIncorporacionDto,
  UsuarioActivoItemDto,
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

  listarUsuariosActivos(): Promise<UsuarioActivoItemDto[]> {
    return webApiRequest<UsuarioActivoItemDto[]>("/auth/usuarios-activos", {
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

  notificarCumpleanosAhora(): Promise<ProcesarRecordatoriosCumpleanosOutput> {
    return webApiRequest<ProcesarRecordatoriosCumpleanosOutput>(
      "/dashboard/cumpleanos/notificar-ahora",
      {
        method: "POST",
        requireAuth: true
      }
    );
  },

  listarPersonas(filtros?: {
    estado?: EstadoPersonaDto | "";
    q?: string;
    signal?: AbortSignal;
  }): Promise<{ total: number; items: PersonaListaItemDto[] }> {
    const params = new URLSearchParams();
    if (filtros?.estado) params.set("estado", filtros.estado);
    if (filtros?.q && filtros.q.trim().length > 0) {
      params.set("q", filtros.q.trim());
    }
    const qs = params.toString();
    return webApiRequest<{ total: number; items: PersonaListaItemDto[] }>(
      `/personas${qs ? `?${qs}` : ""}`,
      { method: "GET", requireAuth: true, signal: filtros?.signal }
    );
  },

  buscarGlobal(params: {
    q: string;
    limite?: number;
    estado?: EstadoPersonaDto | "";
    signal?: AbortSignal;
  }): Promise<BusquedaGlobalResponseDto> {
    const search = new URLSearchParams();
    search.set("q", params.q.trim());
    if (params.limite) search.set("limite", String(params.limite));
    if (params.estado) search.set("estado", params.estado);
    return webApiRequest<BusquedaGlobalResponseDto>(
      `/busqueda?${search.toString()}`,
      { method: "GET", requireAuth: true, signal: params.signal }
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
  },

  registrarVisitante(payload: {
    nombre: string;
    apellido: string;
    telefono: string;
    fechaVisita: string;
    email?: string | null;
    notaVisita?: string;
  }): Promise<RegistrarVisitanteOutput> {
    return webApiRequest<RegistrarVisitanteOutput>("/personas/visitantes", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  registrarContactoOperativo(payload: {
    personaId: string;
    seguimientoPendienteId?: string | null;
    canalContacto: CanalContactoOperativoDto;
    nota: string;
    confirmarAsistenteRecurrente: boolean;
  }): Promise<RegistrarContactoOperativoOutput> {
    return webApiRequest<RegistrarContactoOperativoOutput>(
      "/seguimientos/contacto",
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
    );
  },

  // --- Ministerios (RN-03) ---
  listarMinisterios(): Promise<{ total: number; items: MinisterioWebItemDto[] }> {
    return webApiRequest<{ total: number; items: MinisterioWebItemDto[] }>(
      "/ministerios",
      { method: "GET", requireAuth: true }
    );
  },

  crearMinisterio(payload: {
    nombre: string;
    descripcion: string;
    esSensible: boolean;
  }): Promise<MinisterioWebItemDto> {
    return webApiRequest<MinisterioWebItemDto>("/ministerios", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  asignarAMinisterio(
    ministerioId: string,
    payload: {
      personaId: string;
      rolEnMinisterio: RolEnMinisterioDto;
      esExcepcionAutorizada: boolean;
      justificacionExcepcion?: string | null;
      notaAuditoria?: string;
    }
  ): Promise<AsignarAMinisterioOutput> {
    return webApiRequest<AsignarAMinisterioOutput>(
      `/ministerios/${ministerioId}/asignaciones`,
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
    );
  },

  // --- Consejería Confidencial (RN-06) ---
  listarMisNotasConfidenciales(): Promise<ListarNotasConfidencialesUsuarioOutput> {
    return webApiRequest<ListarNotasConfidencialesUsuarioOutput>(
      "/notas-confidenciales/mias",
      { method: "GET", requireAuth: true }
    );
  },

  consultarNotasConfidencialesPersona(
    personaId: string
  ): Promise<ConsultarNotasConfidencialesPersonaOutput> {
    return webApiRequest<ConsultarNotasConfidencialesPersonaOutput>(
      `/notas-confidenciales/persona/${personaId}`,
      { method: "GET", requireAuth: true }
    );
  },

  crearNotaConfidencial(payload: {
    personaId: string;
    categoria: CategoriaNotaConfidencialDto;
    tituloResumen?: string;
    contenido: string;
  }): Promise<CrearNotaConfidencialOutput> {
    return webApiRequest<CrearNotaConfidencialOutput>("/notas-confidenciales", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  compartirNotaConfidencial(
    notaId: string,
    payload: { destinatarioUsuarioId: string; motivo: string }
  ): Promise<CompartirNotaPastoralOutput> {
    return webApiRequest<CompartirNotaPastoralOutput>(
      `/notas-confidenciales/${notaId}/compartir`,
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
    );
  },

  revocarAccesoNotaConfidencial(
    notaId: string,
    payload: { destinatarioUsuarioId: string; motivo?: string | null }
  ): Promise<RevocarAccesoNotaPastoralOutput> {
    return webApiRequest<RevocarAccesoNotaPastoralOutput>(
      `/notas-confidenciales/${notaId}/revocar`,
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
    );
  },

  consultarAuditoriaNotaConfidencial(
    notaId: string
  ): Promise<AuditoriaConfidencialItemDto[]> {
    return webApiRequest<AuditoriaConfidencialItemDto[]>(
      `/notas-confidenciales/${notaId}/auditoria`,
      { method: "GET", requireAuth: true }
    );
  }
};
