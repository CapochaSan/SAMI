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
  FormatoReporteExportableDto,
  InvitacionResumenDto,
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
  ReportesCongregacionalesResponseDto,
  RevocarAccesoNotaPastoralOutput,
  RolEnMinisterioDto,
  TipoIncorporacionDto,
  TipoReporteExportableDto,
  UsuarioActivoItemDto,
  UsuarioPerfilDto
} from "../contracts";
import {
  DEMO_BANDEJA,
  DEMO_DASHBOARD,
  DEMO_MINISTERIOS,
  DEMO_PERSONAS,
  DEMO_REPORTES,
  obtenerDemoPersonaDetalle
} from "../../features/demo/demo-data";
import {
  obtenerSesionWeb,
  webApiDownload,
  webApiRequest
} from "./http-client";

function esSesionDemo(): boolean {
  return obtenerSesionWeb()?.usuario?.estadoVinculacion === "SIN_IGLESIA";
}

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

  solicitarCodigoRegistro(email: string): Promise<{
    email: string;
    expiraEnMinutos: number;
    mensaje: string;
  }> {
    return webApiRequest("/auth/codigo/solicitar", {
      method: "POST",
      body: { email },
      requireAuth: false
    });
  },

  verificarCodigoYCrearUsuario(payload: {
    email: string;
    codigo: string;
    password: string;
  }): Promise<AuthResponseDto> {
    return webApiRequest<AuthResponseDto>("/auth/codigo/verificar", {
      method: "POST",
      body: payload,
      requireAuth: false
    });
  },

  loginConGoogle(idToken: string): Promise<AuthResponseDto> {
    return webApiRequest<AuthResponseDto>("/auth/google", {
      method: "POST",
      body: { idToken },
      requireAuth: false
    });
  },

  // --- Iglesias e Invitaciones (Bloque 4D) ---
  inicializarIglesia(payload: {
    nombre: string;
    localidad?: string;
  }): Promise<
    AuthResponseDto & {
      iglesia: { id: string; nombre: string; localidad: string };
    }
  > {
    return webApiRequest("/iglesias/inicializar", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  listarMisInvitacionesPendientes(): Promise<InvitacionResumenDto[]> {
    return webApiRequest<InvitacionResumenDto[]>(
      "/iglesias/invitaciones/pendientes-mias",
      { method: "GET", requireAuth: true }
    );
  },

  aceptarInvitacion(token: string): Promise<AuthResponseDto> {
    return webApiRequest<AuthResponseDto>("/iglesias/invitaciones/aceptar", {
      method: "POST",
      body: { token },
      requireAuth: true
    });
  },

  obtenerPanelUsuariosEInvitaciones(): Promise<{
    iglesia: { id: string; nombre: string; localidad: string } | null;
    usuarios: Array<{
      id: string;
      email: string;
      rol: string;
      esAncianoOPastor: boolean;
      proveedorAuth: string;
      personaId: string | null;
      creadoEn: string;
    }>;
    invitaciones: InvitacionResumenDto[];
  }> {
    return webApiRequest("/iglesias/invitaciones", {
      method: "GET",
      requireAuth: true
    });
  },

  crearInvitacion(payload: {
    emailInvitado: string;
    rolAsignado: string;
    personaIdOpcional?: string | null;
  }): Promise<InvitacionResumenDto> {
    return webApiRequest<InvitacionResumenDto>("/iglesias/invitaciones", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  revocarInvitacion(invitacionId: string): Promise<{
    invitacionId: string;
    estado: string;
    mensaje: string;
  }> {
    return webApiRequest(`/iglesias/invitaciones/${invitacionId}`, {
      method: "DELETE",
      requireAuth: true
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
    if (esSesionDemo()) {
      return Promise.resolve(DEMO_DASHBOARD);
    }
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
    if (esSesionDemo()) {
      const q = (filtros?.q ?? "").trim().toLowerCase();
      const items = DEMO_PERSONAS.filter((p) => {
        if (filtros?.estado && p.estado !== filtros.estado) return false;
        if (!q) return true;
        return (
          p.nombreCompleto.toLowerCase().includes(q) ||
          p.telefono.includes(q)
        );
      });
      return Promise.resolve({ total: items.length, items });
    }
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
    if (esSesionDemo()) {
      const norm = (s: string) =>
        s
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase();
      const q = norm(params.q.trim());
      const personas = DEMO_PERSONAS.filter(
        (p) =>
          (!params.estado || p.estado === params.estado) &&
          (norm(p.nombreCompleto).includes(q) ||
            p.telefono.includes(params.q.replace(/\D/g, "") || "___"))
      ).map((p) => ({
        id: p.id,
        nombre: p.nombre,
        apellido: p.apellido,
        nombreCompleto: p.nombreCompleto,
        telefono: p.telefono,
        email: p.email,
        estado: p.estado,
        fechaVisita: p.fechaVisita,
        relevancia: 0.9
      }));
      const ministerios = params.estado
        ? []
        : DEMO_MINISTERIOS.filter((m) => norm(m.nombre).includes(q)).map(
            (m) => ({
              id: m.id,
              nombre: m.nombre,
              descripcion: m.descripcion,
              esSensible: m.esSensible,
              cantidadIntegrantes: m.integrantesActivos.length,
              relevancia: 0.9
            })
          );
      return Promise.resolve({
        termino: params.q.trim(),
        total: personas.length + ministerios.length,
        personas,
        ministerios
      });
    }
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
    if (esSesionDemo()) {
      return Promise.resolve(obtenerDemoPersonaDetalle(id));
    }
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
    if (esSesionDemo()) {
      return Promise.resolve({
        totalPendientes: DEMO_BANDEJA.length,
        items: DEMO_BANDEJA
      });
    }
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
    if (esSesionDemo()) {
      return Promise.resolve({
        total: DEMO_MINISTERIOS.length,
        items: DEMO_MINISTERIOS
      });
    }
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

  desasignarDeMinisterio(
    ministerioId: string,
    personaId: string
  ): Promise<{
    ministerioId: string;
    ministerioNombre: string;
    personaId: string;
    personaNombre: string;
    mensaje: string;
  }> {
    return webApiRequest(
      `/ministerios/${ministerioId}/asignaciones/${personaId}`,
      {
        method: "DELETE",
        requireAuth: true
      }
    );
  },

  // --- Reportes Estadísticos y Exportación (Bloque 4C) ---
  obtenerReportesResumen(filtros?: {
    desde?: string;
    hasta?: string;
  }): Promise<ReportesCongregacionalesResponseDto> {
    if (esSesionDemo()) {
      return Promise.resolve(DEMO_REPORTES);
    }
    const params = new URLSearchParams();
    if (filtros?.desde) params.set("desde", filtros.desde);
    if (filtros?.hasta) params.set("hasta", filtros.hasta);
    const qs = params.toString();
    return webApiRequest<ReportesCongregacionalesResponseDto>(
      `/reportes/resumen${qs ? `?${qs}` : ""}`,
      { method: "GET", requireAuth: true }
    );
  },

  exportarReporte(params: {
    tipo: TipoReporteExportableDto;
    formato: FormatoReporteExportableDto;
    desde?: string;
    hasta?: string;
  }): Promise<{ blob: Blob; filename: string }> {
    const search = new URLSearchParams();
    search.set("tipo", params.tipo);
    search.set("formato", params.formato);
    if (params.desde) search.set("desde", params.desde);
    if (params.hasta) search.set("hasta", params.hasta);
    return webApiDownload(`/reportes/exportar?${search.toString()}`);
  },

  // --- Consejería Confidencial (RN-06) ---
  listarMisNotasConfidenciales(): Promise<ListarNotasConfidencialesUsuarioOutput> {
    if (esSesionDemo()) {
      return Promise.resolve({ misNotas: [], compartidasConmigo: [] });
    }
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
