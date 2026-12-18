import {
  AceptarConfidencialidadDto,
  ActualizarAsignacionTareaDto,
  ArchivarNotasLoteDto,
  AsignacionTareaMinisterioDto,
  AuthResponseDto,
  CalendarioAgendaResponseDto,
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
  FamiliaItemMobileDto,
  FiltrosConsejeriaQueryDto,
  IcsTokenResponseDto,
  ListarBandejaSeguimientoOutput,
  ListarNotasConfidencialesUsuarioOutput,
  LoginRequestDto,
  MinisterioResumenMobileDto,
  PersonaResumenMobileDto,
  RegistrarContactoOperativoOutput,
  RegistrarVisitanteOutput,
  RevocarReglaComparticionDto,
  RolFamiliarDto,
  SubgrupoDetalleDto,
  SubgrupoResumenDto,
  UsuarioActivoMobileDto,
  UsuarioPerfilDto
} from "../contracts";
import { apiRequest } from "./http-client";

export interface RegistrarVisitantePayload {
  nombre: string;
  apellido: string;
  telefono?: string | null;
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

export interface CrearNotaConfidencialMobilePayload {
  personaId: string;
  categoria?: CategoriaNotaConfidencialDto;
  tituloResumen?: string | null;
  contenido: string;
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
  },

  listarPersonas(): Promise<{ total: number; items: PersonaResumenMobileDto[] }> {
    return apiRequest<{ total: number; items: PersonaResumenMobileDto[] }>(
      "/personas",
      {
        method: "GET",
        requireAuth: true
      }
    );
  },

  listarMinisterios(): Promise<{
    total: number;
    items: MinisterioResumenMobileDto[];
  }> {
    return apiRequest<{
      total: number;
      items: MinisterioResumenMobileDto[];
    }>("/ministerios", {
      method: "GET",
      requireAuth: true
    });
  },

  listarUsuariosActivos(): Promise<UsuarioActivoMobileDto[]> {
    return apiRequest<UsuarioActivoMobileDto[]>("/auth/usuarios-activos", {
      method: "GET",
      requireAuth: true
    });
  },

  listarMisNotasConfidenciales(
    filtros?: Partial<
      Omit<FiltrosConsejeriaQueryDto, "fechaDesde" | "fechaHasta"> & {
        fechaDesde?: string | Date;
        fechaHasta?: string | Date;
      }
    >
  ): Promise<ListarNotasConfidencialesUsuarioOutput> {
    const params = new URLSearchParams();
    if (filtros?.personaId) params.set("personaId", filtros.personaId);
    if (filtros?.ministerioId) params.set("ministerioId", filtros.ministerioId);
    if (filtros?.edadMin !== undefined) {
      params.set("edadMin", String(filtros.edadMin));
    }
    if (filtros?.edadMax !== undefined) {
      params.set("edadMax", String(filtros.edadMax));
    }
    if (filtros?.sexo) params.set("sexo", filtros.sexo);
    if (filtros?.fechaDesde) {
      params.set(
        "fechaDesde",
        filtros.fechaDesde instanceof Date
          ? filtros.fechaDesde.toISOString().slice(0, 10)
          : filtros.fechaDesde
      );
    }
    if (filtros?.fechaHasta) {
      params.set(
        "fechaHasta",
        filtros.fechaHasta instanceof Date
          ? filtros.fechaHasta.toISOString().slice(0, 10)
          : filtros.fechaHasta
      );
    }
    if (filtros?.categoria) params.set("categoria", filtros.categoria);
    const qs = params.toString();
    return apiRequest<ListarNotasConfidencialesUsuarioOutput>(
      `/notas-confidenciales/mias${qs ? `?${qs}` : ""}`,
      {
        method: "GET",
        requireAuth: true,
        noCache: true
      }
    );
  },

  crearNotaConfidencial(
    payload: CrearNotaConfidencialMobilePayload
  ): Promise<CrearNotaConfidencialOutput> {
    return apiRequest<CrearNotaConfidencialOutput>("/notas-confidenciales", {
      method: "POST",
      body: payload,
      requireAuth: true,
      noCache: true
    });
  },

  compartirLoteNotasConfidenciales(
    payload: CompartirLoteNotasConfidencialesDto
  ): Promise<{
    reglaId: string;
    totalNotasCompartidas: number;
    mensaje: string;
  }> {
    return apiRequest<{
      reglaId: string;
      totalNotasCompartidas: number;
      mensaje: string;
    }>("/notas-confidenciales/compartir-lote", {
      method: "POST",
      body: payload,
      requireAuth: true,
      noCache: true
    });
  },

  revocarReglaComparticion(
    reglaId: string,
    payload?: Omit<RevocarReglaComparticionDto, "reglaId">
  ): Promise<{
    reglaId: string;
    notasAfectadas: number;
    mensaje: string;
  }> {
    return apiRequest<{
      reglaId: string;
      notasAfectadas: number;
      mensaje: string;
    }>(`/notas-confidenciales/reglas/${reglaId}/revocar`, {
      method: "POST",
      body: payload ?? {},
      requireAuth: true,
      noCache: true
    });
  },

  aceptarConfidencialidadCompartida(
    payload: AceptarConfidencialidadDto
  ): Promise<{
    aceptado: boolean;
    accesosActualizados: number;
    mensaje: string;
  }> {
    return apiRequest<{
      aceptado: boolean;
      accesosActualizados: number;
      mensaje: string;
    }>("/notas-confidenciales/aceptar-confidencialidad", {
      method: "POST",
      body: payload,
      requireAuth: true,
      noCache: true
    });
  },

  archivarNotasConfidencialesLote(
    payload: ArchivarNotasLoteDto
  ): Promise<{
    totalActualizadas: number;
    archivada: boolean;
    mensaje: string;
  }> {
    return apiRequest<{
      totalActualizadas: number;
      archivada: boolean;
      mensaje: string;
    }>("/notas-confidenciales/archivar-lote", {
      method: "PATCH",
      body: payload,
      requireAuth: true,
      noCache: true
    });
  },

  // --- Células y Encuentros ---
  listarCelulas(): Promise<{ total: number; items: CelulaResumenDto[] }> {
    return apiRequest<{ total: number; items: CelulaResumenDto[] }>("/celulas", {
      method: "GET",
      requireAuth: true
    });
  },

  obtenerDetalleCelula(celulaId: string): Promise<CelulaDetalleDto> {
    return apiRequest<CelulaDetalleDto>(`/celulas/${celulaId}`, {
      method: "GET",
      requireAuth: true
    });
  },

  listarEncuentrosCelula(
    celulaId: string
  ): Promise<{ total: number; items: EncuentroCelulaResumenDto[] }> {
    return apiRequest<{ total: number; items: EncuentroCelulaResumenDto[] }>(
      `/celulas/encuentros/listado?celulaId=${encodeURIComponent(celulaId)}`,
      {
        method: "GET",
        requireAuth: true
      }
    );
  },

  crearEncuentroCelula(
    celulaId: string,
    payload: CrearEncuentroCelulaDto
  ): Promise<EncuentroCelulaResumenDto> {
    return apiRequest<EncuentroCelulaResumenDto>(
      `/celulas/${celulaId}/encuentros`,
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
    );
  },

  // --- Clases / Subgrupos (Escuela Bíblica) ---
  listarSubgruposMinisterio(
    ministerioId: string
  ): Promise<{ total: number; items: SubgrupoResumenDto[] }> {
    return apiRequest<{ total: number; items: SubgrupoResumenDto[] }>(
      `/ministerios/${ministerioId}/subgrupos`,
      {
        method: "GET",
        requireAuth: true
      }
    );
  },

  obtenerDetalleSubgrupo(
    ministerioId: string,
    subgrupoId: string
  ): Promise<SubgrupoDetalleDto> {
    return apiRequest<SubgrupoDetalleDto>(
      `/ministerios/${ministerioId}/subgrupos/${subgrupoId}`,
      {
        method: "GET",
        requireAuth: true
      }
    );
  },

  listarEncuentrosSubgrupo(
    ministerioId: string,
    subgrupoId: string
  ): Promise<{ total: number; items: EncuentroSubgrupoDto[] }> {
    return apiRequest<{ total: number; items: EncuentroSubgrupoDto[] }>(
      `/ministerios/${ministerioId}/subgrupos/${subgrupoId}/encuentros`,
      {
        method: "GET",
        requireAuth: true
      }
    );
  },

  crearEncuentroSubgrupo(
    ministerioId: string,
    subgrupoId: string,
    payload: CrearEncuentroSubgrupoDto
  ): Promise<EncuentroSubgrupoDto> {
    return apiRequest<EncuentroSubgrupoDto>(
      `/ministerios/${ministerioId}/subgrupos/${subgrupoId}/encuentros`,
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
    );
  },

  // --- Agenda y Feed .ics ---
  obtenerCalendarioAgenda(params: {
    desde: string;
    hasta: string;
    ministerioId?: string;
  }): Promise<CalendarioAgendaResponseDto> {
    const query = new URLSearchParams({
      desde: params.desde,
      hasta: params.hasta
    });
    if (params.ministerioId) {
      query.set("ministerioId", params.ministerioId);
    }
    return apiRequest<CalendarioAgendaResponseDto>(
      `/agenda/calendario?${query.toString()}`,
      {
        method: "GET",
        requireAuth: true
      }
    );
  },

  obtenerTokenIcs(): Promise<IcsTokenResponseDto> {
    return apiRequest<IcsTokenResponseDto>("/agenda/ics/token", {
      method: "GET",
      requireAuth: true
    });
  },

  regenerarTokenIcs(): Promise<IcsTokenResponseDto> {
    return apiRequest<IcsTokenResponseDto>("/agenda/ics/regenerar", {
      method: "POST",
      requireAuth: true
    });
  },

  // --- Tareas de Ministerio ---
  listarAsignacionesTareaMinisterio(
    ministerioId: string,
    params?: {
      desde?: string;
      hasta?: string;
      personaId?: string;
      tipoTareaId?: string;
    }
  ): Promise<{ items: AsignacionTareaMinisterioDto[]; puedeGestionar: boolean }> {
    const query = new URLSearchParams();
    if (params?.desde) query.set("desde", params.desde);
    if (params?.hasta) query.set("hasta", params.hasta);
    if (params?.personaId) query.set("personaId", params.personaId);
    if (params?.tipoTareaId) query.set("tipoTareaId", params.tipoTareaId);
    const qs = query.toString();
    return apiRequest<{
      items: AsignacionTareaMinisterioDto[];
      puedeGestionar: boolean;
    }>(`/ministerios/${ministerioId}/tareas/asignaciones${qs ? `?${qs}` : ""}`, {
      method: "GET",
      requireAuth: true
    });
  },

  actualizarAsignacionTareaMinisterio(
    ministerioId: string,
    asigId: string,
    payload: ActualizarAsignacionTareaDto
  ): Promise<AsignacionTareaMinisterioDto> {
    return apiRequest<AsignacionTareaMinisterioDto>(
      `/ministerios/${ministerioId}/tareas/asignaciones/${asigId}`,
      {
        method: "PATCH",
        body: payload,
        requireAuth: true
      }
    );
  },

  // --- Grupos Familiares ---
  listarFamilias(
    q?: string
  ): Promise<{ total: number; items: FamiliaItemMobileDto[] }> {
    const query = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
    return apiRequest<{ total: number; items: FamiliaItemMobileDto[] }>(
      `/familias${query}`,
      {
        method: "GET",
        requireAuth: true
      }
    );
  },

  agregarIntegrantesFamilia(
    familiaId: string,
    payload: {
      integrantes: Array<{ personaId: string; rolFamiliar: RolFamiliarDto }>;
      moverSiEstabaEnOtraFamilia?: boolean;
    }
  ): Promise<{
    familia: FamiliaItemMobileDto | null;
    agregados: number;
    movidos: number;
    mensaje: string;
  }> {
    return apiRequest<{
      familia: FamiliaItemMobileDto | null;
      agregados: number;
      movidos: number;
      mensaje: string;
    }>(`/familias/${familiaId}/integrantes`, {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  quitarIntegranteFamilia(
    familiaId: string,
    personaId: string
  ): Promise<{ ok?: boolean; mensaje?: string }> {
    return apiRequest<{ ok?: boolean; mensaje?: string }>(
      `/familias/${familiaId}/integrantes/${personaId}`,
      {
        method: "DELETE",
        requireAuth: true
      }
    );
  },

  // --- Push Notifications (Expo Mobile) ---
  suscribirPushExpo(payload: {
    expoPushToken: string;
    userAgent?: string | null;
  }): Promise<{ ok: boolean }> {
    return apiRequest<{ ok: boolean }>("/notificaciones/push/suscribir", {
      method: "POST",
      body: {
        tipo: "EXPO",
        expoPushToken: payload.expoPushToken,
        userAgent: payload.userAgent ?? "Expo Mobile"
      },
      requireAuth: true
    });
  },

  desuscribirPushExpo(expoPushToken: string): Promise<{ ok: boolean }> {
    return apiRequest<{ ok: boolean }>("/notificaciones/push/desuscribir", {
      method: "DELETE",
      body: { endpoint: expoPushToken },
      requireAuth: true
    });
  },

  obtenerPreferenciasNotificaciones(): Promise<{
    recordatoriosAsistencia: boolean;
    tareasAsignadas: boolean;
    reunionesGenerales: boolean;
    reunionesMinisterio: boolean;
    anticipacionMinutos: 15 | 30 | 60 | 1440;
  }> {
    return apiRequest("/usuarios/me/preferencias-notificaciones", {
      method: "GET",
      requireAuth: true
    });
  },

  actualizarPreferenciasNotificaciones(payload: {
    recordatoriosAsistencia?: boolean;
    tareasAsignadas?: boolean;
    reunionesGenerales?: boolean;
    reunionesMinisterio?: boolean;
    anticipacionMinutos?: 15 | 30 | 60 | 1440;
  }): Promise<{
    recordatoriosAsistencia: boolean;
    tareasAsignadas: boolean;
    reunionesGenerales: boolean;
    reunionesMinisterio: boolean;
    anticipacionMinutos: 15 | 30 | 60 | 1440;
  }> {
    return apiRequest("/usuarios/me/preferencias-notificaciones", {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  enviarRecordatorioAsistenciaCelula(celulaId: string): Promise<{
    celulasNotificadas: number;
    correosEnviados: number;
    mensaje: string;
  }> {
    return apiRequest(`/celulas/${celulaId}/recordatorio-asistencia`, {
      method: "POST",
      body: {},
      requireAuth: true
    });
  }
};
