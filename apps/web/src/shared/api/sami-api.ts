import {
  AceptarConfidencialidadDto,
  ActualizarCronogramaDto,
  ActualizarMinisterioDto,
  ActualizarNotaReunionDto,
  ActualizarPermisosUsuarioDto,
  ActualizarPersonaDto,
  ActualizarProcesoPastoralDto,
  ActualizarReunionAgendaDto,
  AsignacionMasivaMinisterioOutput,
  AsignacionTareaMinisterioDto,
  AsignarAMinisterioOutput,
  AsistenciaEncuentroItemDto,
  ActualizarPreferenciasAlertasAuditoriaDto,
  AuditoriaConfidencialItemDto,
  AuditoriaSistemaItemDto,
  AuthResponseDto,
  AvanzarEtapaPersonaDto,
  BusquedaGlobalResponseDto,
  CalendarioAgendaResponseDto,
  CanalContactoOperativoDto,
  CategoriaNotaConfidencialDto,
  CelulaDetalleDto,
  CelulaResumenDto,
  CompartirLoteNotasConfidencialesDto,
  CompartirNotaPastoralOutput,
  ConcluirProcesoPastoralDto,
  ConsultarNotasConfidencialesPersonaOutput,
  CrearCronogramaDto,
  CrearNotaConfidencialOutput,
  CrearNotaReunionDto,
  CrearProcesoPastoralDto,
  CrearReunionAgendaDto,
  DashboardResumenWebDto,
  DetalleMinisterioWebDto,
  EditarNotaConfidencialDto,
  EncuentroCelulaDetalleDto,
  EncuentroCelulaResumenDto,
  EstadoAsignacionTareaDto,
  EstadoPersonaDto,
  ExportarTablaPersonalizadaDto,
  FamiliaConsultaItemDto,
  FormatoReporteExportableDto,
  FrecuenciaCelulaDto,
  GestionarFamiliaDto,
  GrupoFamiliarDetalleDto,
  ImportarPersonasLoteOutput,
  InvitacionResumenDto,
  ListarBandejaSeguimientoWebOutput,
  ListarNotasConfidencialesUsuarioOutput,
  LoginRequestDto,
  MinisterioWebItemDto,
  NotaPersonalCelulaVisibleDto,
  NotaReunionDto,
  PermisoMinisterioUsuarioDto,
  PersonaDetalleDto,
  PersonaListaItemDto,
  PreferenciasAlertasAuditoriaDto,
  ProcesarRecordatoriosCumpleanosOutput,
  PromoverAMiembroOutput,
  RegistrarContactoOperativoOutput,
  RegistrarMiembroDirectoOutput,
  RegistrarVisitanteOutput,
  ReglaComparticionResumenDto,
  ReporteCelulasResponseDto,
  ReportesCongregacionalesResponseDto,
  ReporteTareasMinisterioResponseDto,
  RevertirAuditoriaResponseDto,
  RevocarAccesoNotaPastoralOutput,
  RolEnCelulaDto,
  RolEnMinisterioDto,
  RolFamiliarDto,
  RolSistema,
  SexoDto,
  SuscribirMinisterioCronogramaDto,
  TipoIncorporacionDto,
  TipoReporteExportableDto,
  TipoSeguimientoCelulaDto,
  TipoTareaMinisterioDto,
  UsuarioActivoItemDto,
  UsuarioPerfilDto,
  UsuarioSinIglesiaDto
} from "../contracts";
import {
  DEMO_BANDEJA,
  DEMO_DASHBOARD,
  DEMO_MINISTERIOS,
  DEMO_PERSONAS,
  DEMO_REPORTES,
  obtenerDemoMinisterioDetalle,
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
  fechaBautismo?: string | null;
  iglesiaOrigen?: string | null;
  notaPastoral: string;
}

export const samiWebApi = {
  generarSsoSaacTicket(): Promise<{ ticket: string; expiresInSeconds: number }> {
    return webApiRequest<{ ticket: string; expiresInSeconds: number }>(
      "/auth/sso-ticket",
      {
        method: "POST"
      }
    );
  },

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
      activo: boolean;
      esAncianoOPastor: boolean;
      verTodosMinisterios: boolean;
      puedeModificarPersonas?: boolean;
      verTodasCelulas?: boolean;
      permisosMinisterios: PermisoMinisterioUsuarioDto[];
      proveedorAuth: string;
      personaId: string | null;
      creadoEn: string;
      enLinea?: boolean;
      lastSeenAt?: string | null;
      appActiva?: import("../contracts").AppPresenciaDto | null;
    }>;
    usuariosSinIglesia?: UsuarioSinIglesiaDto[];
    invitaciones: InvitacionResumenDto[];
  }> {
    return webApiRequest("/iglesias/invitaciones", {
      method: "GET",
      requireAuth: true
    });
  },

  enviarHeartbeat(app: import("../contracts").AppPresenciaDto = "SAMI"): Promise<void> {
    return webApiRequest<void>("/auth/heartbeat", {
      method: "POST",
      body: { app },
      requireAuth: true
    });
  },

  obtenerPresenciaActivos(): Promise<
    import("../contracts").PresenciaActivaResponseDto
  > {
    return webApiRequest<import("../contracts").PresenciaActivaResponseDto>(
      "/admin/presencia/activos",
      {
        method: "GET",
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  vincularUsuarioAPersona(
    usuarioId: string,
    personaId: string | null
  ): Promise<{
    usuario: {
      id: string;
      email: string;
      rol: string;
      activo: boolean;
      personaId: string | null;
    };
    mensaje: string;
  }> {
    return webApiRequest(`/iglesias/usuarios/${usuarioId}/vincular-persona`, {
      method: "PATCH",
      body: { personaId },
      requireAuth: true
    });
  },

  resetearPasswordUsuario(
    usuarioId: string,
    nuevaPassword: string
  ): Promise<{ id: string; email: string; mensaje: string }> {
    return webApiRequest(`/iglesias/usuarios/${usuarioId}/reset-password`, {
      method: "POST",
      body: { nuevaPassword },
      requireAuth: true
    });
  },

  cambiarEstadoUsuario(
    usuarioId: string,
    activo: boolean
  ): Promise<{ id: string; activo: boolean; mensaje: string }> {
    return webApiRequest(`/iglesias/usuarios/${usuarioId}/estado`, {
      method: "PATCH",
      body: { activo },
      requireAuth: true
    });
  },

  eliminarUsuario(
    usuarioId: string
  ): Promise<{ ok: boolean; id: string; mensaje: string }> {
    return webApiRequest(`/usuarios/${usuarioId}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  actualizarRolUsuario(
    usuarioId: string,
    payload: { rol: RolSistema; esAncianoOPastor?: boolean }
  ): Promise<{ id: string; rol: string; esAncianoOPastor: boolean; mensaje: string }> {
    return webApiRequest(`/iglesias/usuarios/${usuarioId}/rol`, {
      method: "PATCH",
      body: payload,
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

  obtenerResumenDashboard(): Promise<DashboardResumenWebDto> {
    if (esSesionDemo()) {
      return Promise.resolve({
        ...DEMO_DASHBOARD,
        alcance: "GLOBAL",
        mostrarSeguimientos: false
      });
    }
    return webApiRequest<DashboardResumenWebDto>("/dashboard/resumen", {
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
    sexo?: SexoDto | "";
    edadMin?: number;
    edadMax?: number;
    filtroServicio?: "SIRVIENDO" | "SIN_SERVICIO" | "";
    sinDiscipulador?: boolean;
    signal?: AbortSignal;
  }): Promise<{ total: number; items: PersonaListaItemDto[] }> {
    if (esSesionDemo()) {
      const q = (filtros?.q ?? "").trim().toLowerCase();
      const items = DEMO_PERSONAS.filter((p) => {
        if (!filtros?.estado && p.estado === "FALLECIDO") return false;
        if (filtros?.estado && p.estado !== filtros.estado) return false;
        if (filtros?.sexo && p.sexo !== filtros.sexo) return false;
        if (filtros?.edadMin !== undefined && (p.edad === null || p.edad < filtros.edadMin)) {
          return false;
        }
        if (filtros?.edadMax !== undefined && (p.edad === null || p.edad > filtros.edadMax)) {
          return false;
        }
        if (filtros?.filtroServicio === "SIRVIENDO" && !p.estaSirviendo) {
          return false;
        }
        if (filtros?.filtroServicio === "SIN_SERVICIO" && p.estaSirviendo) {
          return false;
        }
        if (filtros?.sinDiscipulador && p.tieneDiscipulador) {
          return false;
        }
        if (!q) return true;
        return (
          p.nombreCompleto.toLowerCase().includes(q) ||
          (p.telefono ?? "").includes(q) ||
          (p.barrioZona ?? "").toLowerCase().includes(q)
        );
      });
      return Promise.resolve({ total: items.length, items });
    }
    const params = new URLSearchParams();
    if (filtros?.estado) params.set("estado", filtros.estado);
    if (filtros?.q && filtros.q.trim().length > 0) {
      params.set("q", filtros.q.trim());
    }
    if (filtros?.sexo) params.set("sexo", filtros.sexo);
    if (filtros?.edadMin !== undefined) {
      params.set("edadMin", String(filtros.edadMin));
    }
    if (filtros?.edadMax !== undefined) {
      params.set("edadMax", String(filtros.edadMax));
    }
    if (filtros?.filtroServicio) {
      params.set("filtroServicio", filtros.filtroServicio);
    }
    if (filtros?.sinDiscipulador) {
      params.set("sinDiscipulador", "true");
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
            (p.telefono ?? "").includes(params.q.replace(/\D/g, "") || "___"))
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

  actualizarPersona(
    personaId: string,
    payload: Partial<ActualizarPersonaDto>
  ): Promise<{
    personaId: string;
    nombreCompleto: string;
    mensaje: string;
  }> {
    return webApiRequest(`/personas/${personaId}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  avanzarEtapaPersona(
    personaId: string,
    payload: AvanzarEtapaPersonaDto
  ): Promise<{
    personaId: string;
    estadoActual: EstadoPersonaDto;
    mensaje: string;
  }> {
    return webApiRequest(`/personas/${personaId}/etapa`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  cambiarEstadoPersona(
    personaId: string,
    payload: {
      destino: EstadoPersonaDto;
      nota: string;
      tipoIncorporacion?: "BAUTISMO_LOCAL" | "TRASLADO_CERTIFICADO";
      fechaBautismo?: string | Date | null;
      iglesiaOrigen?: string | null;
    }
  ): Promise<{
    personaId: string;
    nombreCompleto: string;
    estadoAnterior: EstadoPersonaDto;
    estadoActual: EstadoPersonaDto;
    estadoNombreLegible: string;
    ministeriosCerrados: string[];
    celulasCerradas?: number;
    mensaje: string;
  }> {
    return webApiRequest(`/personas/${personaId}/estado`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  actualizarDisciplinaPersona(
    personaId: string,
    payload: {
      enDisciplina: boolean;
      motivoDisciplina?: string | null;
      fechaInicioDisciplina?: string | Date | null;
      cerrarAsignacionesActivas?: boolean;
    }
  ): Promise<{
    personaId: string;
    enDisciplina: boolean;
    fechaInicioDisciplina: string | null;
    motivoDisciplina: string | null;
    ministeriosCerrados: string[];
    celulasCerradas?: number;
    mensaje: string;
  }> {
    return webApiRequest(`/personas/${personaId}/disciplina`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  registrarSeguimientoOperativoPersona(
    personaId: string,
    payload: { tipo?: string; nota: string }
  ): Promise<{
    id: string;
    tipo: string;
    fecha: string;
    autorId: string;
    nota: string;
    completado: boolean;
    mensaje: string;
  }> {
    return webApiRequest(`/personas/${personaId}/seguimientos`, {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  gestionarFamilia(
    personaId: string,
    payload: GestionarFamiliaDto
  ): Promise<{
    grupoFamiliar: GrupoFamiliarDetalleDto | null;
    mensaje: string;
  }> {
    return webApiRequest(`/personas/${personaId}/familia`, {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  registrarMiembroDirecto(payload: {
    nombre: string;
    apellido: string;
    telefono?: string | null;
    email?: string | null;
    fechaVisita?: string | null;
    fechaNacimiento?: string | null;
    sexo?: SexoDto | null;
    estadoCivil?: string | null;
    tipoIncorporacion: TipoIncorporacionDto;
    fechaBautismo?: string | null;
    iglesiaOrigen?: string | null;
    notaPastoral?: string;
  }): Promise<RegistrarMiembroDirectoOutput> {
    if (esSesionDemo()) {
      const nombreCompleto = `${payload.nombre} ${payload.apellido}`.trim();
      return Promise.resolve({
        personaId: `demo-miembro-${Date.now()}`,
        nombreCompleto,
        telefonoNormalizado: payload.telefono ?? null,
        estado: "MIEMBRO_BAUTIZADO",
        fechaBautismo: payload.fechaBautismo ?? null,
        seguimientoId: `demo-seg-${Date.now()}`,
        mensaje: `¡Miembro registrado en modo demostración! ${nombreCompleto} ya figura como Miembro Bautizado.`
      });
    }
    return webApiRequest<RegistrarMiembroDirectoOutput>("/personas/miembros", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  importarPersonasLote(payload: {
    estadoPorDefecto:
      | "VISITANTE_NUEVO"
      | "ASISTENTE_RECURRENTE"
      | "EN_DISCIPULADO"
      | "MIEMBRO_BAUTIZADO";
    politicaDuplicados: "OMITIR" | "ACTUALIZAR_FALTANTES";
    ministerioId?: string | null;
    rolEnMinisterio:
      | "TITULAR_LIDER"
      | "SERVIDOR_COLABORADOR"
      | "ASISTENTE_MINISTERIO";
    filas: Array<{
      nombre: string;
      apellido: string;
      telefono?: string | null;
      email?: string | null;
      fechaNacimiento?: string | null;
      sexo?: SexoDto | null;
      estadoCivil?: string | null;
      estado?: EstadoPersonaDto | null;
      fechaVisita?: string | null;
      fechaBautismo?: string | null;
      iglesiaOrigen?: string | null;
      nota?: string | null;
    }>;
  }): Promise<ImportarPersonasLoteOutput> {
    return webApiRequest<ImportarPersonasLoteOutput>(
      "/personas/importar-lote",
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
    );
  },

  eliminarPersonaPorError(
    personaId: string,
    motivo: string
  ): Promise<{ personaId: string; nombreCompleto: string; mensaje: string }> {
    return webApiRequest(`/personas/${personaId}`, {
      method: "DELETE",
      body: { motivo },
      requireAuth: true
    });
  },

  listarBandejaSeguimiento(opciones?: {
    alcance?: "MIS_SUSCRIPCIONES" | "DISPONIBLES" | "TODOS";
  }): Promise<ListarBandejaSeguimientoWebOutput> {
    if (esSesionDemo()) {
      return Promise.resolve({
        totalPendientes: DEMO_BANDEJA.length,
        totalDisponiblesParaTomar: 0,
        items: DEMO_BANDEJA.map((i) => ({
          ...i,
          suscriptoPorMi: true,
          acompanantes: []
        }))
      });
    }
    const qs = opciones?.alcance
      ? `?alcance=${encodeURIComponent(opciones.alcance)}`
      : "";
    return webApiRequest<ListarBandejaSeguimientoWebOutput>(
      `/seguimientos/bandeja${qs}`,
      {
        method: "GET",
        requireAuth: true
      }
    );
  },

  listarMisSuscripcionesSeguimiento(): Promise<{ personaIds: string[] }> {
    if (esSesionDemo()) {
      return Promise.resolve({ personaIds: [] });
    }
    return webApiRequest<{ personaIds: string[] }>(
      "/seguimientos/suscripciones/mias",
      {
        method: "GET",
        requireAuth: true
      }
    );
  },

  suscribirseSeguimiento(
    personaId: string
  ): Promise<{ personaId: string; suscripto: boolean; mensaje: string }> {
    return webApiRequest("/seguimientos/suscripciones", {
      method: "POST",
      body: { personaId },
      requireAuth: true
    });
  },

  desuscribirseSeguimiento(
    personaId: string
  ): Promise<{ personaId: string; suscripto: boolean; mensaje: string }> {
    return webApiRequest(`/seguimientos/suscripciones/${personaId}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  actualizarSuscripcionesSeguimientoLote(
    personaIds: string[],
    accion: "SUSCRIBIR" | "DESUSCRIBIR"
  ): Promise<{ totalAfectadas: number; mensaje: string }> {
    return webApiRequest("/seguimientos/suscripciones/lote", {
      method: "POST",
      body: { personaIds, accion },
      requireAuth: true
    });
  },

  registrarVisitante(payload: {
    nombre: string;
    apellido: string;
    telefono?: string | null;
    fechaVisita: string;
    email?: string | null;
    notaVisita?: string;
  }): Promise<RegistrarVisitanteOutput> {
    if (esSesionDemo()) {
      const nombreCompleto = `${payload.nombre} ${payload.apellido}`.trim();
      return Promise.resolve({
        personaId: `demo-vis-${Date.now()}`,
        seguimientoId: `demo-seg-${Date.now()}`,
        nombreCompleto,
        telefonoNormalizado: payload.telefono ?? null,
        estado: "VISITANTE_NUEVO",
        esReingresoOExistente: false,
        mensaje: `Visitante ${nombreCompleto} registrado en modo demostración.`
      });
    }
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

  obtenerDetalleMinisterio(
    ministerioId: string
  ): Promise<DetalleMinisterioWebDto> {
    if (esSesionDemo()) {
      return Promise.resolve({
        ...obtenerDemoMinisterioDetalle(ministerioId),
        requiereSeguimiento: true,
        nivelAccesoUsuario: "GESTION"
      });
    }
    return webApiRequest<DetalleMinisterioWebDto>(
      `/ministerios/${ministerioId}`,
      { method: "GET", requireAuth: true }
    );
  },

  actualizarMinisterio(
    ministerioId: string,
    payload: ActualizarMinisterioDto
  ): Promise<MinisterioWebItemDto> {
    return webApiRequest<MinisterioWebItemDto>(`/ministerios/${ministerioId}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  guardarConfiguracionDashboard(
    payload: import("../contracts").ConfiguracionDashboardDto
  ): Promise<{ configuracionDashboard: import("../contracts").ConfiguracionDashboardDto }> {
    return webApiRequest("/usuarios/me/dashboard", {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  // --- Subgrupos / Escuela Bíblica (Bloque 8A/8B) ---
  async listarSubgruposMinisterio(
    ministerioId: string
  ): Promise<import("../contracts").SubgrupoResumenDto[]> {
    const raw = await webApiRequest<
      | import("../contracts").SubgrupoResumenDto[]
      | {
          items?: import("../contracts").SubgrupoResumenDto[];
          data?: import("../contracts").SubgrupoResumenDto[];
          subgrupos?: import("../contracts").SubgrupoResumenDto[];
        }
    >(`/ministerios/${ministerioId}/subgrupos`, {
      method: "GET",
      requireAuth: true
    });
    if (Array.isArray(raw)) return raw;
    return Array.isArray(raw?.items)
      ? raw.items
      : Array.isArray(raw?.data)
        ? raw.data
        : Array.isArray(raw?.subgrupos)
          ? raw.subgrupos
          : [];
  },

  crearSubgrupoMinisterio(
    ministerioId: string,
    payload: import("../contracts").CrearSubgrupoDto
  ): Promise<import("../contracts").SubgrupoResumenDto> {
    return webApiRequest(`/ministerios/${ministerioId}/subgrupos`, {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  obtenerSubgrupoMinisterio(
    ministerioId: string,
    subgrupoId: string
  ): Promise<import("../contracts").SubgrupoDetalleDto> {
    return webApiRequest(`/ministerios/${ministerioId}/subgrupos/${subgrupoId}`, {
      method: "GET",
      requireAuth: true
    });
  },

  actualizarSubgrupoMinisterio(
    ministerioId: string,
    subgrupoId: string,
    payload: import("../contracts").ActualizarSubgrupoDto
  ): Promise<import("../contracts").SubgrupoResumenDto> {
    return webApiRequest(`/ministerios/${ministerioId}/subgrupos/${subgrupoId}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  eliminarSubgrupoMinisterio(
    ministerioId: string,
    subgrupoId: string
  ): Promise<{ mensaje: string }> {
    return webApiRequest(`/ministerios/${ministerioId}/subgrupos/${subgrupoId}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  asignarIntegrantesSubgrupo(
    ministerioId: string,
    subgrupoId: string,
    payload: import("../contracts").AsignarIntegrantesSubgrupoDto
  ): Promise<{ mensaje: string }> {
    return webApiRequest(
      `/ministerios/${ministerioId}/subgrupos/${subgrupoId}/asignaciones`,
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
    );
  },

  quitarIntegranteSubgrupo(
    ministerioId: string,
    subgrupoId: string,
    personaId: string
  ): Promise<{ mensaje: string }> {
    return webApiRequest(
      `/ministerios/${ministerioId}/subgrupos/${subgrupoId}/asignaciones/${personaId}`,
      {
        method: "DELETE",
        requireAuth: true
      }
    );
  },

  async listarEncuentrosSubgrupo(
    ministerioId: string,
    subgrupoId: string
  ): Promise<import("../contracts").EncuentroSubgrupoDto[]> {
    const raw = await webApiRequest<
      | import("../contracts").EncuentroSubgrupoDto[]
      | {
          items?: import("../contracts").EncuentroSubgrupoDto[];
          data?: import("../contracts").EncuentroSubgrupoDto[];
        }
    >(`/ministerios/${ministerioId}/subgrupos/${subgrupoId}/encuentros`, {
      method: "GET",
      requireAuth: true
    });
    if (Array.isArray(raw)) return raw;
    return Array.isArray(raw?.items)
      ? raw.items
      : Array.isArray(raw?.data)
        ? raw.data
        : [];
  },

  crearEncuentroSubgrupo(
    ministerioId: string,
    subgrupoId: string,
    payload: import("../contracts").CrearEncuentroSubgrupoDto
  ): Promise<import("../contracts").EncuentroSubgrupoDto> {
    return webApiRequest(
      `/ministerios/${ministerioId}/subgrupos/${subgrupoId}/encuentros`,
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
    );
  },

  asignarMasivoAMinisterio(
    ministerioId: string,
    payload: {
      personaIds: string[];
      rolEnMinisterio: RolEnMinisterioDto;
      esExcepcionAutorizada?: boolean;
      justificacionExcepcion?: string | null;
    }
  ): Promise<AsignacionMasivaMinisterioOutput> {
    return webApiRequest<AsignacionMasivaMinisterioOutput>(
      `/ministerios/${ministerioId}/asignaciones-masivas`,
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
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

  actualizarEncargadoMinisterio(
    ministerioId: string,
    personaId: string,
    esEncargado: boolean
  ): Promise<{
    ministerioId: string;
    personaId: string;
    rolEnMinisterio: RolEnMinisterioDto;
    esEncargado: boolean;
    mensaje: string;
  }> {
    return webApiRequest(
      `/ministerios/${ministerioId}/asignaciones/${personaId}/encargado`,
      {
        method: "PATCH",
        body: { esEncargado },
        requireAuth: true
      }
    );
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
    ministerioId?: string;
  }): Promise<ReportesCongregacionalesResponseDto> {
    if (esSesionDemo()) {
      return Promise.resolve(DEMO_REPORTES);
    }
    const params = new URLSearchParams();
    if (filtros?.desde) params.set("desde", filtros.desde);
    if (filtros?.hasta) params.set("hasta", filtros.hasta);
    if (filtros?.ministerioId) params.set("ministerioId", filtros.ministerioId);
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
  listarMisNotasConfidenciales(filtros?: {
    personaId?: string;
    ministerioId?: string;
    edadMin?: number;
    edadMax?: number;
    sexo?: SexoDto | "";
    fechaDesde?: string;
    fechaHasta?: string;
    categoria?: CategoriaNotaConfidencialDto | "";
  }): Promise<ListarNotasConfidencialesUsuarioOutput> {
    if (esSesionDemo()) {
      return Promise.resolve({
        misNotas: [],
        compartidasConmigo: [],
        archivadas: [],
        reglasOtorgadas: [],
        reglasRecibidas: []
      });
    }
    const qs = new URLSearchParams();
    if (filtros?.personaId) qs.set("personaId", filtros.personaId);
    if (filtros?.ministerioId) qs.set("ministerioId", filtros.ministerioId);
    if (filtros?.edadMin !== undefined) {
      qs.set("edadMin", String(filtros.edadMin));
    }
    if (filtros?.edadMax !== undefined) {
      qs.set("edadMax", String(filtros.edadMax));
    }
    if (filtros?.sexo) qs.set("sexo", filtros.sexo);
    if (filtros?.fechaDesde) qs.set("fechaDesde", filtros.fechaDesde);
    if (filtros?.fechaHasta) qs.set("fechaHasta", filtros.fechaHasta);
    if (filtros?.categoria) qs.set("categoria", filtros.categoria);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return webApiRequest<ListarNotasConfidencialesUsuarioOutput>(
      `/notas-confidenciales/mias${suffix}`,
      { method: "GET", requireAuth: true, bypassCache: true }
    );
  },

  consultarNotasConfidencialesPersona(
    personaId: string
  ): Promise<ConsultarNotasConfidencialesPersonaOutput> {
    return webApiRequest<ConsultarNotasConfidencialesPersonaOutput>(
      `/notas-confidenciales/persona/${personaId}`,
      { method: "GET", requireAuth: true, bypassCache: true }
    );
  },

  crearNotaConfidencial(payload: {
    personaId?: string;
    categoria: CategoriaNotaConfidencialDto;
    tituloResumen?: string;
    contenido: string;
    procesoId?: string | null;
  }): Promise<CrearNotaConfidencialOutput> {
    return webApiRequest<CrearNotaConfidencialOutput>("/notas-confidenciales", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  editarNotaConfidencial(
    notaId: string,
    payload: EditarNotaConfidencialDto
  ): Promise<{ notaId: string; mensaje: string }> {
    return webApiRequest(`/notas-confidenciales/${notaId}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  eliminarNotaConfidencial(
    notaId: string
  ): Promise<{ notaId: string; mensaje: string }> {
    return webApiRequest(`/notas-confidenciales/${notaId}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  listarProcesosPastorales(): Promise<
    import("../contracts").ProcesoPastoralResumenDto[]
  > {
    return webApiRequest("/notas-confidenciales/procesos", {
      method: "GET",
      requireAuth: true
    });
  },

  obtenerProcesoPastoral(
    procesoId: string
  ): Promise<import("../contracts").ProcesoPastoralResumenDto> {
    return webApiRequest(`/notas-confidenciales/procesos/${procesoId}`, {
      method: "GET",
      requireAuth: true
    });
  },

  crearProcesoPastoral(
    payload: CrearProcesoPastoralDto
  ): Promise<import("../contracts").ProcesoPastoralResumenDto> {
    return webApiRequest("/notas-confidenciales/procesos", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarProcesoPastoral(
    procesoId: string,
    payload: ActualizarProcesoPastoralDto
  ): Promise<{ id: string; mensaje: string }> {
    return webApiRequest(`/notas-confidenciales/procesos/${procesoId}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  concluirProcesoPastoral(
    procesoId: string,
    payload: ConcluirProcesoPastoralDto
  ): Promise<{ id: string; estado: "CONCLUIDO"; mensaje: string }> {
    return webApiRequest(
      `/notas-confidenciales/procesos/${procesoId}/concluir`,
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
    );
  },

  reabrirProcesoPastoral(
    procesoId: string
  ): Promise<{ id: string; estado: "EN_CURSO"; mensaje: string }> {
    return webApiRequest(
      `/notas-confidenciales/procesos/${procesoId}/reabrir`,
      {
        method: "POST",
        requireAuth: true
      }
    );
  },

  compartirProcesoPastoral(
    procesoId: string,
    payload: { destinatarioUsuarioId: string; motivo: string }
  ): Promise<{ reglaId: string; notasCompartidasCount: number; mensaje: string }> {
    return webApiRequest(
      `/notas-confidenciales/procesos/${procesoId}/compartir`,
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
    );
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

  compartirLoteNotasConfidenciales(
    payload: CompartirLoteNotasConfidencialesDto
  ): Promise<{
    regla: ReglaComparticionResumenDto;
    notasCompartidasCount: number;
    mensaje: string;
  }> {
    return webApiRequest("/notas-confidenciales/compartir-lote", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  revocarReglaComparticion(
    reglaId: string,
    motivo?: string
  ): Promise<{
    reglaId: string;
    notasRevocadasCount: number;
    fechaRevocacion: string;
    mensaje: string;
  }> {
    return webApiRequest(`/notas-confidenciales/reglas/${reglaId}/revocar`, {
      method: "POST",
      body: { motivo: motivo ?? null },
      requireAuth: true
    });
  },

  aceptarConfidencialidadCompartida(
    payload: AceptarConfidencialidadDto
  ): Promise<{
    fechaAceptacion: string;
    notasDesbloqueadasCount: number;
    mensaje: string;
  }> {
    return webApiRequest("/notas-confidenciales/aceptar-confidencialidad", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  archivarNotasConfidencialesLote(
    notaIds: string[],
    archivar: boolean
  ): Promise<{ procesadas: number; archivar: boolean; mensaje: string }> {
    return webApiRequest("/notas-confidenciales/archivar-lote", {
      method: "PATCH",
      body: { notaIds, archivar },
      requireAuth: true
    });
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
      { method: "GET", requireAuth: true, bypassCache: true }
    );
  },

  // --- Agenda, Cronogramas Recurrentes, Suscripciones y Reuniones de Equipo ---
  obtenerCalendarioAgenda(params: {
    desde: string;
    hasta: string;
    ministerioId?: string;
  }): Promise<CalendarioAgendaResponseDto> {
    if (esSesionDemo()) {
      return Promise.resolve({
        desde: params.desde,
        hasta: params.hasta,
        ocurrencias: [],
        cronogramas: [],
        cronogramasGenerales: [],
        reuniones: []
      });
    }
    const qs = new URLSearchParams();
    qs.set("desde", params.desde);
    qs.set("hasta", params.hasta);
    if (params.ministerioId) qs.set("ministerioId", params.ministerioId);
    return webApiRequest<CalendarioAgendaResponseDto>(
      `/agenda/calendario?${qs.toString()}`,
      { method: "GET", requireAuth: true }
    );
  },

  crearCronograma(
    payload: CrearCronogramaDto
  ): Promise<{ id: string; mensaje: string }> {
    return webApiRequest("/agenda/cronogramas", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarCronograma(
    id: string,
    payload: ActualizarCronogramaDto
  ): Promise<{ id: string; mensaje: string }> {
    return webApiRequest(`/agenda/cronogramas/${id}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  eliminarCronograma(id: string): Promise<{ mensaje: string }> {
    return webApiRequest(`/agenda/cronogramas/${id}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  suscribirMinisterioACronograma(
    cronogramaId: string,
    payload: SuscribirMinisterioCronogramaDto
  ): Promise<{ id: string; mensaje: string }> {
    return webApiRequest(`/agenda/cronogramas/${cronogramaId}/suscripciones`, {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  desuscribirMinisterioDeCronograma(
    cronogramaId: string,
    ministerioId: string
  ): Promise<{ mensaje: string }> {
    return webApiRequest(
      `/agenda/cronogramas/${cronogramaId}/suscripciones/${ministerioId}`,
      { method: "DELETE", requireAuth: true }
    );
  },

  crearReunionAgenda(
    payload: CrearReunionAgendaDto
  ): Promise<{ id: string; mensaje: string }> {
    return webApiRequest("/agenda/reuniones", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarReunionAgenda(
    id: string,
    payload: ActualizarReunionAgendaDto
  ): Promise<{ id: string; mensaje: string }> {
    return webApiRequest(`/agenda/reuniones/${id}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  eliminarReunionAgenda(id: string): Promise<{ mensaje: string }> {
    return webApiRequest(`/agenda/reuniones/${id}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  agregarNotaReunion(
    reunionId: string,
    payload: CrearNotaReunionDto
  ): Promise<NotaReunionDto> {
    return webApiRequest<NotaReunionDto>(`/agenda/reuniones/${reunionId}/notas`, {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarNotaReunion(
    notaId: string,
    payload: ActualizarNotaReunionDto
  ): Promise<{ id: string; mensaje: string }> {
    return webApiRequest(`/agenda/notas/${notaId}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  eliminarNotaReunion(notaId: string): Promise<{ mensaje: string }> {
    return webApiRequest(`/agenda/notas/${notaId}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  listarEspaciosComunes(): Promise<import("../contracts").EspacioComunDto[]> {
    return webApiRequest("/agenda/espacios-comunes", {
      method: "GET",
      requireAuth: true
    });
  },

  crearEspacioComun(
    payload: import("../contracts").CrearEspacioComunDto
  ): Promise<import("../contracts").EspacioComunDto> {
    return webApiRequest("/agenda/espacios-comunes", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  eliminarEspacioComun(id: string): Promise<{ mensaje: string }> {
    return webApiRequest(`/agenda/espacios-comunes/${id}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  listarPeriodosReceso(): Promise<import("../contracts").PeriodoRecesoDto[]> {
    return webApiRequest("/agenda/recesos", {
      method: "GET",
      requireAuth: true
    });
  },

  crearPeriodoReceso(
    payload: import("../contracts").CrearPeriodoRecesoDto
  ): Promise<import("../contracts").PeriodoRecesoDto> {
    return webApiRequest("/agenda/recesos", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarPeriodoReceso(
    id: string,
    payload: import("../contracts").ActualizarPeriodoRecesoDto
  ): Promise<import("../contracts").PeriodoRecesoDto> {
    return webApiRequest(`/agenda/recesos/${id}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  obtenerTokenIcs(): Promise<{ token: string; url: string }> {
    return webApiRequest("/agenda/ics/token", {
      method: "GET",
      requireAuth: true
    });
  },

  regenerarTokenIcs(): Promise<{ token: string; url: string }> {
    return webApiRequest("/agenda/ics/regenerar", {
      method: "POST",
      requireAuth: true
    });
  },

  obtenerPushPublicKey(): Promise<{ publicKey: string; habilitado: boolean }> {
    return webApiRequest("/notificaciones/push/public-key", {
      method: "GET",
      requireAuth: true
    });
  },

  suscribirPush(payload: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    userAgent?: string;
  }): Promise<{ ok: boolean }> {
    return webApiRequest("/notificaciones/push/suscribir", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  desuscribirPush(endpoint: string): Promise<{ ok: boolean }> {
    return webApiRequest("/notificaciones/push/desuscribir", {
      method: "DELETE",
      body: { endpoint },
      requireAuth: true
    });
  },

  eliminarPeriodoReceso(id: string): Promise<{ mensaje: string }> {
    return webApiRequest(`/agenda/recesos/${id}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  listarCodigosUnion(): Promise<import("../contracts").CodigoUnionIglesiaDto[]> {
    return webApiRequest("/iglesias/codigos-union", {
      method: "GET",
      requireAuth: true
    });
  },

  crearCodigoUnion(
    payload: import("../contracts").CrearCodigoUnionDto
  ): Promise<import("../contracts").CodigoUnionIglesiaDto> {
    return webApiRequest("/iglesias/codigos-union", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  revocarCodigoUnion(id: string): Promise<{ mensaje: string }> {
    return webApiRequest(`/iglesias/codigos-union/${id}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  unirsePorCodigo(
    payload: import("../contracts").UnirsePorCodigoDto
  ): Promise<{
    accessToken?: string;
    refreshToken?: string;
    expiresIn?: number;
    usuario?: import("../contracts").UsuarioPerfilDto;
    iglesiaId: string;
    iglesiaNombre: string;
    estadoVinculacion: string;
    rol: string;
    mensaje: string;
  }> {
    return webApiRequest("/iglesias/unirse-por-codigo", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarPermisosUsuario(
    usuarioId: string,
    payload: ActualizarPermisosUsuarioDto
  ): Promise<{ usuarioId: string; mensaje: string }> {
    return webApiRequest(`/iglesias/usuarios/${usuarioId}/permisos`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  obtenerMiAlcance(): Promise<{
    esAdminGlobal: boolean;
    verTodosMinisterios: boolean;
    puedeModificarPersonas: boolean;
    verTodasCelulas: boolean;
    esEncargadoDeCelula: boolean;
    puedeAccederCelulas: boolean;
    celulasEncargadoIds: string[];
    permisosMinisterios: PermisoMinisterioUsuarioDto[];
    tieneSeguimientoHabilitado: boolean;
  }> {
    if (esSesionDemo()) {
      return Promise.resolve({
        esAdminGlobal: true,
        verTodosMinisterios: true,
        puedeModificarPersonas: true,
        verTodasCelulas: true,
        esEncargadoDeCelula: true,
        puedeAccederCelulas: true,
        celulasEncargadoIds: [],
        permisosMinisterios: [],
        tieneSeguimientoHabilitado: false
      });
    }
    return webApiRequest("/iglesias/mi-alcance", {
      method: "GET",
      requireAuth: true
    });
  },

  listarFamilias(q?: string): Promise<{
    total: number;
    items: FamiliaConsultaItemDto[];
  }> {
    if (esSesionDemo()) {
      return Promise.resolve({ total: 0, items: [] });
    }
    const qs = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
    return webApiRequest(`/familias${qs}`, {
      method: "GET",
      requireAuth: true
    });
  },

  crearFamiliaDirecta(payload: {
    apellidoFamilia: string;
    notas?: string | null;
    integrantes?: Array<{ personaId: string; rolFamiliar: RolFamiliarDto }>;
    moverSiEstabaEnOtraFamilia?: boolean;
  }): Promise<{
    familia: FamiliaConsultaItemDto;
    mensaje: string;
  }> {
    return webApiRequest("/familias", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarFamilia(
    grupoFamiliarId: string,
    payload: { apellidoFamilia: string; notas?: string | null }
  ): Promise<{
    familia: FamiliaConsultaItemDto;
    mensaje: string;
  }> {
    return webApiRequest(`/familias/${grupoFamiliarId}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  agregarIntegrantesFamilia(
    grupoFamiliarId: string,
    payload: {
      integrantes: Array<{ personaId: string; rolFamiliar: RolFamiliarDto }>;
      moverSiEstabaEnOtraFamilia?: boolean;
    }
  ): Promise<{
    familia: FamiliaConsultaItemDto;
    agregados: number;
    movidos: number;
    mensaje: string;
  }> {
    return webApiRequest(`/familias/${grupoFamiliarId}/integrantes`, {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarRolIntegranteFamilia(
    grupoFamiliarId: string,
    personaId: string,
    rolFamiliar: RolFamiliarDto
  ): Promise<{
    familia: FamiliaConsultaItemDto;
    mensaje: string;
  }> {
    return webApiRequest(
      `/familias/${grupoFamiliarId}/integrantes/${personaId}`,
      {
        method: "PATCH",
        body: { rolFamiliar },
        requireAuth: true
      }
    );
  },

  quitarIntegranteFamilia(
    grupoFamiliarId: string,
    personaId: string
  ): Promise<{
    familia: FamiliaConsultaItemDto;
    mensaje: string;
  }> {
    return webApiRequest(
      `/familias/${grupoFamiliarId}/integrantes/${personaId}`,
      {
        method: "DELETE",
        requireAuth: true
      }
    );
  },

  eliminarFamilia(grupoFamiliarId: string): Promise<{
    eliminada: boolean;
    id: string;
    mensaje: string;
  }> {
    return webApiRequest(`/familias/${grupoFamiliarId}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  // --- Células / Grupos Pequeños ---
  listarCelulas(ministerioId?: string): Promise<{
    total: number;
    items: CelulaResumenDto[];
  }> {
    if (esSesionDemo()) {
      return Promise.resolve({ total: 0, items: [] });
    }
    const qs = ministerioId
      ? `?ministerioId=${encodeURIComponent(ministerioId)}`
      : "";
    return webApiRequest(`/celulas${qs}`, {
      method: "GET",
      requireAuth: true
    });
  },

  obtenerDetalleCelula(celulaId: string): Promise<CelulaDetalleDto> {
    return webApiRequest(`/celulas/${celulaId}`, {
      method: "GET",
      requireAuth: true
    });
  },

  crearCelula(payload: {
    nombre: string;
    descripcion?: string;
    ministerioId?: string | null;
    diaSemana?: number | null;
    horario?: string | null;
    horaFin?: string | null;
    frecuencia?: FrecuenciaCelulaDto;
    lugar?: string;
    colorAcento?: string;
    umbralAusenciasConsecutivas?: number | null;
    encargadosIds?: string[];
    asistentesIds?: string[];
  }): Promise<{ celula: CelulaDetalleDto; mensaje: string }> {
    return webApiRequest("/celulas", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarCelula(
    celulaId: string,
    payload: {
      nombre?: string;
      descripcion?: string;
      ministerioId?: string | null;
      diaSemana?: number | null;
      horario?: string | null;
      horaFin?: string | null;
      frecuencia?: FrecuenciaCelulaDto;
      lugar?: string;
      colorAcento?: string;
      colorHex?: string;
      umbralAusenciasConsecutivas?: number | null;
    }
  ): Promise<{ celula: CelulaDetalleDto; mensaje: string }> {
    return webApiRequest(`/celulas/${celulaId}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  agregarIntegrantesCelula(
    celulaId: string,
    integrantes: Array<{ personaId: string; rolEnCelula: RolEnCelulaDto }>
  ): Promise<{ celula: CelulaDetalleDto; mensaje: string }> {
    return webApiRequest(`/celulas/${celulaId}/integrantes`, {
      method: "POST",
      body: { integrantes },
      requireAuth: true
    });
  },

  actualizarRolIntegranteCelula(
    celulaId: string,
    personaId: string,
    rolEnCelula: RolEnCelulaDto
  ): Promise<{ celula: CelulaDetalleDto; mensaje: string }> {
    return webApiRequest(`/celulas/${celulaId}/integrantes/${personaId}`, {
      method: "PATCH",
      body: { rolEnCelula },
      requireAuth: true
    });
  },

  quitarIntegranteCelula(
    celulaId: string,
    personaId: string
  ): Promise<{ celula: CelulaDetalleDto; mensaje: string }> {
    return webApiRequest(`/celulas/${celulaId}/integrantes/${personaId}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  crearSeguimientoCelula(
    celulaId: string,
    payload: {
      personaId?: string | null;
      tipo: TipoSeguimientoCelulaDto;
      fecha?: string;
      nota: string;
    }
  ): Promise<{ celula: CelulaDetalleDto; mensaje: string }> {
    return webApiRequest(`/celulas/${celulaId}/seguimientos`, {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  eliminarSeguimientoCelula(
    celulaId: string,
    seguimientoId: string
  ): Promise<{ celula: CelulaDetalleDto; mensaje: string }> {
    return webApiRequest(
      `/celulas/${celulaId}/seguimientos/${seguimientoId}`,
      {
        method: "DELETE",
        requireAuth: true
      }
    );
  },

  eliminarCelula(
    celulaId: string
  ): Promise<{ eliminada: boolean; id: string; mensaje: string }> {
    return webApiRequest(`/celulas/${celulaId}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  // --- Encuentros y Asistencia de Célula ---
  listarEncuentrosCelula(params?: {
    celulaId?: string;
    ministerioId?: string;
  }): Promise<{
    total: number;
    items: EncuentroCelulaResumenDto[];
  }> {
    if (esSesionDemo()) {
      return Promise.resolve({ total: 0, items: [] });
    }
    const qs = new URLSearchParams();
    if (params?.celulaId) qs.set("celulaId", params.celulaId);
    if (params?.ministerioId) qs.set("ministerioId", params.ministerioId);
    const query = qs.toString();
    return webApiRequest(
      `/celulas/encuentros/listado${query ? `?${query}` : ""}`,
      { method: "GET", requireAuth: true }
    );
  },

  obtenerDetalleEncuentroCelula(
    encuentroId: string
  ): Promise<EncuentroCelulaDetalleDto> {
    return webApiRequest(`/celulas/encuentros/${encuentroId}`, {
      method: "GET",
      requireAuth: true
    });
  },

  crearEncuentroCelula(
    celulaId: string,
    payload: {
      fecha: string;
      tema?: string;
      lugar?: string;
      notasGenerales?: string;
      materialId?: string | null;
    }
  ): Promise<{ encuentro: EncuentroCelulaDetalleDto; mensaje: string }> {
    return webApiRequest(`/celulas/${celulaId}/encuentros`, {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarEncuentroCelula(
    encuentroId: string,
    payload: {
      fecha?: string;
      tema?: string;
      lugar?: string;
      notasGenerales?: string;
      materialId?: string | null;
    }
  ): Promise<{ encuentro: EncuentroCelulaDetalleDto; mensaje: string }> {
    return webApiRequest(`/celulas/encuentros/${encuentroId}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  guardarAsistenciaEncuentroCelula(
    encuentroId: string,
    asistencias: Array<{
      personaId: string;
      presente: boolean;
      nota?: string;
    }>
  ): Promise<{
    encuentro: EncuentroCelulaDetalleDto;
    asistencias?: AsistenciaEncuentroItemDto[];
    mensaje: string;
  }> {
    return webApiRequest(`/celulas/encuentros/${encuentroId}/asistencia`, {
      method: "PUT",
      body: { asistencias },
      requireAuth: true
    });
  },

  eliminarEncuentroCelula(
    encuentroId: string
  ): Promise<{ eliminado: boolean; id: string; mensaje: string }> {
    return webApiRequest(`/celulas/encuentros/${encuentroId}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  // --- Seguimiento Personal Privado de Célula (Cifrado + ACL) ---
  listarNotasPersonalesCelula(celulaId?: string): Promise<{
    propias?: NotaPersonalCelulaVisibleDto[];
    misNotas: NotaPersonalCelulaVisibleDto[];
    compartidasConmigo: NotaPersonalCelulaVisibleDto[];
  }> {
    if (esSesionDemo()) {
      return Promise.resolve({ propias: [], misNotas: [], compartidasConmigo: [] });
    }
    const qs = celulaId ? `?celulaId=${encodeURIComponent(celulaId)}` : "";
    return webApiRequest(`/celulas/notas-personales/mias${qs}`, {
      method: "GET",
      requireAuth: true
    });
  },

  crearNotaPersonalCelula(payload: {
    celulaId: string;
    personaId: string;
    tituloResumen?: string;
    contenido: string;
  }): Promise<{ id: string; mensaje: string }> {
    return webApiRequest("/celulas/notas-personales", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  compartirNotaPersonalCelula(
    notaId: string,
    payload: { destinatarioUsuarioId: string; motivo: string }
  ): Promise<{ notaId: string; mensaje: string }> {
    return webApiRequest(`/celulas/notas-personales/${notaId}/compartir`, {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  revocarNotaPersonalCelula(
    notaId: string,
    destinatarioUsuarioId: string
  ): Promise<{ notaId: string; mensaje: string }> {
    return webApiRequest(`/celulas/notas-personales/${notaId}/revocar`, {
      method: "POST",
      body: { destinatarioUsuarioId },
      requireAuth: true
    });
  },

  eliminarNotaPersonalCelula(
    notaId: string
  ): Promise<{ eliminada: boolean; id: string; mensaje: string }> {
    return webApiRequest(`/celulas/notas-personales/${notaId}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  // --- Recordatorios de Asistencia de Células (Manual por Pastor/Admin) ---
  enviarRecordatorioAsistenciaCelula(
    celulaId: string,
    mensajePastor?: string
  ): Promise<{
    celulasNotificadas: number;
    correosEnviados: number;
    encargadosSinCorreo: number;
    mensaje: string;
  }> {
    return webApiRequest(`/celulas/${celulaId}/recordatorio-asistencia`, {
      method: "POST",
      body: mensajePastor ? { mensajePastor } : {},
      requireAuth: true
    });
  },

  enviarRecordatorioAsistenciaMasivo(payload?: {
    soloPendientes?: boolean;
    mensajePastor?: string;
  }): Promise<{
    celulasNotificadas: number;
    correosEnviados: number;
    encargadosSinCorreo: number;
    mensaje: string;
  }> {
    return webApiRequest("/celulas/recordatorio-asistencia/enviar", {
      method: "POST",
      body: payload ?? { soloPendientes: true },
      requireAuth: true
    });
  },

  listarCelulasPendientesAsistencia(dias = 7): Promise<{
    dias: number;
    desde: string;
    items: Array<{
      id: string;
      nombre: string;
      frecuencia: string;
      diaSemana: number | null;
      horario: string | null;
      ultimoEncuentroAt: string | null;
      ultimoRecordatorioAt: string | null;
      enCooldown24h: boolean;
      encargados: Array<{
        personaId: string;
        nombreCompleto: string;
        email: string | null;
      }>;
    }>;
  }> {
    return webApiRequest(`/celulas/pendientes-asistencia?dias=${dias}`, {
      method: "GET",
      requireAuth: true
    });
  },

  recordarAsistenciaPendientes(celulaIds: string[]): Promise<{
    enviadas: number;
    omitidasPorCooldown: number;
    mensaje: string;
  }> {
    return webApiRequest("/celulas/recordar-asistencia-pendientes", {
      method: "POST",
      body: { celulaIds },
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
    return webApiRequest("/usuarios/me/preferencias-notificaciones", {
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
    return webApiRequest("/usuarios/me/preferencias-notificaciones", {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  listarAuditoriaSistema(params?: {
    usuarioId?: string;
    accion?: string;
    entidad?: string;
    desde?: string;
    hasta?: string;
    q?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    total: number;
    page: number;
    limit: number;
    items: AuditoriaSistemaItemDto[];
  }> {
    const query = new URLSearchParams();
    if (params?.usuarioId) query.set("usuarioId", params.usuarioId);
    if (params?.accion) query.set("accion", params.accion);
    if (params?.entidad) query.set("entidad", params.entidad);
    if (params?.desde) query.set("desde", params.desde);
    if (params?.hasta) query.set("hasta", params.hasta);
    if (params?.q) query.set("q", params.q);
    if (params?.page) query.set("page", String(params.page));
    if (params?.limit) query.set("limit", String(params.limit));
    const qs = query.toString();
    return webApiRequest(`/admin/auditoria${qs ? `?${qs}` : ""}`, {
      method: "GET",
      requireAuth: true
    });
  },

  revertirAuditoriaSistema(
    id: string,
    motivo: string
  ): Promise<RevertirAuditoriaResponseDto> {
    return webApiRequest<RevertirAuditoriaResponseDto>(
      `/admin/auditoria/${encodeURIComponent(id)}/revertir`,
      {
        method: "POST",
        body: { motivo },
        requireAuth: true
      }
    );
  },

  obtenerPreferenciasAlertasAuditoria(): Promise<PreferenciasAlertasAuditoriaDto> {
    return webApiRequest<PreferenciasAlertasAuditoriaDto>(
      "/admin/auditoria/alertas-preferencias",
      {
        method: "GET",
        requireAuth: true
      }
    );
  },

  guardarPreferenciasAlertasAuditoria(
    payload: ActualizarPreferenciasAlertasAuditoriaDto
  ): Promise<PreferenciasAlertasAuditoriaDto> {
    return webApiRequest<PreferenciasAlertasAuditoriaDto>(
      "/admin/auditoria/alertas-preferencias",
      {
        method: "PATCH",
        body: payload,
        requireAuth: true
      }
    );
  },

  enviarDigestSemanalPrueba(): Promise<{
    enviadoA: string;
    tareasPendientes: number;
    reunionesSemana: number;
    celulasPendientes: number;
    modo: "brevo" | "smtp" | "preview";
    mensaje: string;
  }> {
    return webApiRequest("/admin/digest-semanal/enviar-prueba", {
      method: "POST",
      body: {},
      requireAuth: true
    });
  },

  // --- Tareas de Equipo por Ministerio ---
  listarTiposTareaMinisterio(ministerioId: string): Promise<{
    items: TipoTareaMinisterioDto[];
    puedeGestionar: boolean;
  }> {
    if (esSesionDemo()) {
      return Promise.resolve({ items: [], puedeGestionar: true });
    }
    return webApiRequest(`/ministerios/${ministerioId}/tareas/tipos`, {
      method: "GET",
      requireAuth: true
    });
  },

  crearTipoTareaMinisterio(
    ministerioId: string,
    payload: {
      nombre: string;
      descripcion?: string;
      color?: string;
      icono?: string;
    }
  ): Promise<{ item: TipoTareaMinisterioDto; mensaje: string }> {
    return webApiRequest(`/ministerios/${ministerioId}/tareas/tipos`, {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarTipoTareaMinisterio(
    ministerioId: string,
    tipoId: string,
    payload: {
      nombre?: string;
      descripcion?: string;
      color?: string;
      icono?: string;
    }
  ): Promise<{ id: string; mensaje: string }> {
    return webApiRequest(
      `/ministerios/${ministerioId}/tareas/tipos/${tipoId}`,
      {
        method: "PATCH",
        body: payload,
        requireAuth: true
      }
    );
  },

  eliminarTipoTareaMinisterio(
    ministerioId: string,
    tipoId: string
  ): Promise<{ eliminado: boolean; mensaje: string }> {
    return webApiRequest(
      `/ministerios/${ministerioId}/tareas/tipos/${tipoId}`,
      {
        method: "DELETE",
        requireAuth: true
      }
    );
  },

  listarAsignacionesTareaMinisterio(
    ministerioId: string,
    filtros?: {
      desde?: string;
      hasta?: string;
      personaId?: string;
      tipoTareaId?: string;
    }
  ): Promise<{
    items: AsignacionTareaMinisterioDto[];
    puedeGestionar: boolean;
  }> {
    if (esSesionDemo()) {
      return Promise.resolve({ items: [], puedeGestionar: true });
    }
    const qs = new URLSearchParams();
    if (filtros?.desde) qs.set("desde", filtros.desde);
    if (filtros?.hasta) qs.set("hasta", filtros.hasta);
    if (filtros?.personaId) qs.set("personaId", filtros.personaId);
    if (filtros?.tipoTareaId) qs.set("tipoTareaId", filtros.tipoTareaId);
    const q = qs.toString();
    return webApiRequest(
      `/ministerios/${ministerioId}/tareas/asignaciones${q ? `?${q}` : ""}`,
      {
        method: "GET",
        requireAuth: true
      }
    );
  },

  crearAsignacionTareaMinisterio(
    ministerioId: string,
    payload: {
      tipoTareaId: string;
      personaIds: string[];
      fecha: string;
      horaInicio?: string | null;
      tituloEvento?: string;
      notas?: string;
      estado?: EstadoAsignacionTareaDto;
    }
  ): Promise<{ ids: string[]; mensaje: string }> {
    return webApiRequest(`/ministerios/${ministerioId}/tareas/asignaciones`, {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarAsignacionTareaMinisterio(
    ministerioId: string,
    asigId: string,
    payload: {
      tipoTareaId?: string;
      personaId?: string;
      fecha?: string;
      horaInicio?: string | null;
      tituloEvento?: string;
      notas?: string;
      estado?: EstadoAsignacionTareaDto;
    }
  ): Promise<{ id: string; mensaje: string }> {
    return webApiRequest(
      `/ministerios/${ministerioId}/tareas/asignaciones/${asigId}`,
      {
        method: "PATCH",
        body: payload,
        requireAuth: true
      }
    );
  },

  eliminarAsignacionTareaMinisterio(
    ministerioId: string,
    asigId: string
  ): Promise<{ eliminada: boolean; mensaje: string }> {
    return webApiRequest(
      `/ministerios/${ministerioId}/tareas/asignaciones/${asigId}`,
      {
        method: "DELETE",
        requireAuth: true
      }
    );
  },

  // --- Reportes Avanzados (Células, Tareas y Exportación Filtrada con Gráficos PDF) ---
  obtenerReportesCelulas(filtros?: {
    celulaIds?: string[];
    ministerioId?: string;
    desde?: string;
    hasta?: string;
  }): Promise<ReporteCelulasResponseDto> {
    if (esSesionDemo()) {
      return Promise.resolve({
        generadoEn: new Date().toISOString(),
        periodo: { desde: null, hasta: null },
        kpis: {
          totalCelulasAnalizadas: 0,
          totalEncuentros: 0,
          porcentajeAsistenciaPromedio: 0,
          promedioPresentesPorEncuentro: 0,
          miembrosConBajaAsistencia: 0
        },
        asistenciaPorCelula: [],
        asistenciaPorMiembro: [],
        evolucionAsistencia: [],
        temasHablados: []
      });
    }
    const qs = new URLSearchParams();
    if (filtros?.celulaIds && filtros.celulaIds.length > 0) {
      qs.set("celulaIds", filtros.celulaIds.join(","));
    }
    if (filtros?.ministerioId) qs.set("ministerioId", filtros.ministerioId);
    if (filtros?.desde) qs.set("desde", filtros.desde);
    if (filtros?.hasta) qs.set("hasta", filtros.hasta);
    const q = qs.toString();
    return webApiRequest(`/reportes/celulas${q ? `?${q}` : ""}`, {
      method: "GET",
      requireAuth: true
    });
  },

  obtenerReporteTareasMinisterio(filtros?: {
    ministerioId?: string;
    desde?: string;
    hasta?: string;
  }): Promise<ReporteTareasMinisterioResponseDto> {
    if (esSesionDemo()) {
      return Promise.resolve({
        generadoEn: new Date().toISOString(),
        ministerioId: filtros?.ministerioId ?? null,
        ministerioNombre: "Demo",
        kpis: {
          totalAsignaciones: 0,
          completadas: 0,
          confirmadas: 0,
          pendientes: 0,
          tasaCumplimientoPct: 0,
          personasParticipantes: 0
        },
        porTipoTarea: [],
        porPersona: [],
        proximasAsignaciones: []
      });
    }
    const qs = new URLSearchParams();
    if (filtros?.ministerioId) qs.set("ministerioId", filtros.ministerioId);
    if (filtros?.desde) qs.set("desde", filtros.desde);
    if (filtros?.hasta) qs.set("hasta", filtros.hasta);
    const q = qs.toString();
    return webApiRequest(`/reportes/tareas-ministerio${q ? `?${q}` : ""}`, {
      method: "GET",
      requireAuth: true
    });
  },

  exportarTablaFiltrada(
    payload: ExportarTablaPersonalizadaDto
  ): Promise<{ blob: Blob; filename: string }> {
    return webApiDownload("/reportes/exportar-tabla", {
      method: "POST",
      body: payload
    });
  },

  subirAvatarUsuario(
    archivo: Blob,
    nombreArchivo = "avatar.webp"
  ): Promise<{ avatarUrl: string }> {
    const formData = new FormData();
    formData.append("file", archivo, nombreArchivo);
    return webApiRequest<{ avatarUrl: string }>("/usuarios/me/avatar", {
      method: "POST",
      body: formData,
      requireAuth: true
    });
  },

  eliminarAvatarUsuario(): Promise<{ avatarUrl: null }> {
    return webApiRequest<{ avatarUrl: null }>("/usuarios/me/avatar", {
      method: "DELETE",
      requireAuth: true
    });
  },

  listarSeriesMaterial(
    soloActivas?: boolean,
    ministerioId?: string
  ): Promise<{
    total: number;
    items: import("../contracts").SerieMaterialDto[];
  }> {
    const params = new URLSearchParams();
    if (soloActivas) params.set("soloActivas", "true");
    if (ministerioId) params.set("ministerioId", ministerioId);
    const qs = params.toString();
    return webApiRequest(`/materiales/series${qs ? `?${qs}` : ""}`, {
      method: "GET",
      requireAuth: true
    });
  },

  crearSerieMaterial(
    payload: import("../contracts").CrearSerieMaterialDto
  ): Promise<{
    serie: import("../contracts").SerieMaterialDto;
    mensaje: string;
  }> {
    return webApiRequest("/materiales/series", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarSerieMaterial(
    id: string,
    payload: import("../contracts").ActualizarSerieMaterialDto
  ): Promise<{
    serie: import("../contracts").SerieMaterialDto;
    mensaje: string;
  }> {
    return webApiRequest(`/materiales/series/${id}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  eliminarSerieMaterial(id: string): Promise<{
    eliminada: boolean;
    materialesPreservados: number;
    mensaje: string;
  }> {
    return webApiRequest(`/materiales/series/${id}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  listarEtiquetasMaterial(
    ministerioId?: string
  ): Promise<{ etiquetas: string[] }> {
    const qs = ministerioId
      ? `?ministerioId=${encodeURIComponent(ministerioId)}`
      : "";
    return webApiRequest(`/materiales/etiquetas${qs}`, {
      method: "GET",
      requireAuth: true
    });
  },

  listarMateriales(filtros?: {
    q?: string;
    tipo?: string;
    serieId?: string;
    etiqueta?: string;
    eventoId?: string;
    alcance?: string;
    celulaId?: string;
    ministerioId?: string;
    claseEscuelaBiblicaId?: string;
    estadoPublicacion?: string;
    contexto?: "celulas" | "ministerio" | "clase";
  }): Promise<{
    total: number;
    items: import("../contracts").MaterialItemDto[];
    puedeGestionar: boolean;
  }> {
    const qs = new URLSearchParams();
    if (filtros?.q?.trim()) qs.set("q", filtros.q.trim());
    if (filtros?.tipo) qs.set("tipo", filtros.tipo);
    if (filtros?.serieId) qs.set("serieId", filtros.serieId);
    if (filtros?.etiqueta) qs.set("etiqueta", filtros.etiqueta);
    if (filtros?.eventoId) qs.set("eventoId", filtros.eventoId);
    if (filtros?.alcance) qs.set("alcance", filtros.alcance);
    if (filtros?.celulaId) qs.set("celulaId", filtros.celulaId);
    if (filtros?.ministerioId) qs.set("ministerioId", filtros.ministerioId);
    if (filtros?.claseEscuelaBiblicaId) {
      qs.set("claseEscuelaBiblicaId", filtros.claseEscuelaBiblicaId);
    }
    if (filtros?.estadoPublicacion) {
      qs.set("estadoPublicacion", filtros.estadoPublicacion);
    }
    if (filtros?.contexto) qs.set("contexto", filtros.contexto);
    const q = qs.toString();
    return webApiRequest(`/materiales${q ? `?${q}` : ""}`, {
      method: "GET",
      requireAuth: true
    });
  },

  listarEventosDisponiblesMaterial(ministerioId?: string): Promise<{
    items: Array<{
      id: string;
      titulo: string;
      fechaInicio: string;
      lugar: string;
      ministerioId: string | null;
      ministerioNombre: string | null;
    }>;
  }> {
    const qs = ministerioId
      ? `?ministerioId=${encodeURIComponent(ministerioId)}`
      : "";
    return webApiRequest(`/materiales/eventos-disponibles${qs}`, {
      method: "GET",
      requireAuth: true
    });
  },

  obtenerDescargaMaterial(id: string): Promise<{ url: string }> {
    return webApiRequest(`/materiales/${id}/descarga`, {
      method: "GET",
      requireAuth: true,
      bypassCache: true
    });
  },

  crearMaterial(
    payload: FormData | import("../contracts").CrearMaterialDto
  ): Promise<{
    material: import("../contracts").MaterialItemDto;
    mensaje: string;
  }> {
    return webApiRequest("/materiales", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarMaterial(
    id: string,
    payload: FormData | import("../contracts").ActualizarMaterialDto
  ): Promise<{
    material: import("../contracts").MaterialItemDto;
    mensaje: string;
  }> {
    return webApiRequest(`/materiales/${id}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  eliminarMaterial(
    id: string
  ): Promise<{ eliminado: boolean; mensaje: string }> {
    return webApiRequest(`/materiales/${id}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  obtenerStorageMonitor(
    refresh = false
  ): Promise<import("../contracts").StorageMonitorResponseDto> {
    const qs = refresh ? "?refresh=true" : "";
    return webApiRequest(`/admin/auditoria/storage${qs}`, {
      method: "GET",
      requireAuth: true
    });
  },

  eliminarArchivoHuerfanoStorage(
    payload: import("../contracts").EliminarArchivoHuerfanoInputDto
  ): Promise<{ ok: true; mensaje: string }> {
    return webApiRequest("/admin/auditoria/storage/archivo", {
      method: "DELETE",
      body: payload,
      requireAuth: true
    });
  },

  listarBiblioteca(filtros?: {
    alcance?: string;
    ministerioId?: string;
    categoria?: string;
    serieId?: string;
    q?: string;
  }): Promise<{
    total: number;
    items: import("../contracts").MaterialItemDto[];
    series: import("../contracts").SerieMaterialDto[];
    ministeriosVisibles: Array<{ id: string; nombre: string }>;
    ministeriosGestionables: Array<{ id: string; nombre: string }>;
  }> {
    const params = new URLSearchParams();
    if (filtros?.alcance) params.set("alcance", filtros.alcance);
    if (filtros?.ministerioId) params.set("ministerioId", filtros.ministerioId);
    if (filtros?.categoria) params.set("categoria", filtros.categoria);
    if (filtros?.serieId) params.set("serieId", filtros.serieId);
    if (filtros?.q?.trim()) params.set("q", filtros.q.trim());
    const qs = params.toString() ? `?${params.toString()}` : "";
    return webApiRequest(`/biblioteca${qs}`, {
      method: "GET",
      requireAuth: true,
      bypassCache: true
    });
  },

  asignarMaterialMinisterio(
    materialId: string,
    ministerioId: string
  ): Promise<{ ok: true; mensaje: string }> {
    return webApiRequest(`/biblioteca/${materialId}/ministerios`, {
      method: "POST",
      body: { ministerioId },
      requireAuth: true
    });
  },

  quitarMaterialMinisterio(
    materialId: string,
    ministerioId: string
  ): Promise<{ ok: true; mensaje: string }> {
    return webApiRequest(
      `/biblioteca/${materialId}/ministerios/${ministerioId}`,
      {
        method: "DELETE",
        requireAuth: true
      }
    );
  },

  cambiarVisibilidadBiblioteca(
    materialId: string,
    payload: { esPublicoIglesia: boolean; soloLideres?: boolean }
  ): Promise<{
    ok: true;
    esPublicoIglesia: boolean;
    soloLideres: boolean;
    mensaje: string;
  }> {
    return webApiRequest(`/biblioteca/${materialId}/visibilidad`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  obtenerPreferenciasNotifAdmin(): Promise<{
    nuevoUsuarioEmail: boolean;
    nuevoUsuarioPush: boolean;
    invitacionCanjeadaEmail: boolean;
    invitacionCanjeadaPush: boolean;
  }> {
    return webApiRequest("/admin/notificaciones/preferencias", {
      method: "GET",
      requireAuth: true,
      bypassCache: true
    });
  },

  guardarPreferenciasNotifAdmin(payload: {
    nuevoUsuarioEmail?: boolean;
    nuevoUsuarioPush?: boolean;
    invitacionCanjeadaEmail?: boolean;
    invitacionCanjeadaPush?: boolean;
  }): Promise<{
    nuevoUsuarioEmail: boolean;
    nuevoUsuarioPush: boolean;
    invitacionCanjeadaEmail: boolean;
    invitacionCanjeadaPush: boolean;
  }> {
    return webApiRequest("/admin/notificaciones/preferencias", {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  // --- Fase 11: Biblioteca curada por célula y Favoritos / En lectura ---
  listarMaterialesCelula(
    celulaId: string,
    params?: { q?: string; categoria?: string; serieId?: string }
  ): Promise<{
    total: number;
    items: import("../contracts").MaterialItemDto[];
    series: import("../contracts").SerieMaterialDto[];
    puedeGestionar: boolean;
  }> {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.categoria) qs.set("categoria", params.categoria);
    if (params?.serieId) qs.set("serieId", params.serieId);
    const qStr = qs.toString();
    return webApiRequest(
      `/celulas/${encodeURIComponent(celulaId)}/materiales${qStr ? `?${qStr}` : ""}`,
      { method: "GET", requireAuth: true, bypassCache: true }
    );
  },

  vincularMaterialesCelula(
    celulaId: string,
    payload: import("../contracts").VincularMaterialesCelulaDto
  ): Promise<{ vinculados: number; totalSolicitados: number; mensaje: string }> {
    return webApiRequest(
      `/celulas/${encodeURIComponent(celulaId)}/materiales/vincular`,
      { method: "POST", body: payload, requireAuth: true }
    );
  },

  desvincularMaterialCelula(
    celulaId: string,
    materialId: string
  ): Promise<{
    desvinculado: boolean;
    materialPreservado: boolean;
    mensaje: string;
  }> {
    return webApiRequest(
      `/celulas/${encodeURIComponent(celulaId)}/materiales/${encodeURIComponent(materialId)}`,
      { method: "DELETE", requireAuth: true }
    );
  },

  actualizarEstadoLecturaMaterial(
    materialId: string,
    payload: import("../contracts").MaterialUsuarioEstadoInputDto
  ): Promise<{
    materialId: string;
    estadoUsuario: import("../contracts").MaterialUsuarioEstadoDto;
  }> {
    return webApiRequest(
      `/materiales/${encodeURIComponent(materialId)}/estado-lectura`,
      { method: "PUT", body: payload, requireAuth: true }
    );
  },

  listarMisMaterialesGuardados(ministerioId?: string): Promise<{
    total: number;
    items: import("../contracts").MaterialItemDto[];
  }> {
    const qs = ministerioId
      ? `?ministerioId=${encodeURIComponent(ministerioId)}`
      : "";
    return webApiRequest(`/materiales/mis-guardados${qs}`, {
      method: "GET",
      requireAuth: true,
      bypassCache: true
    });
  },

  // --- Fase 15: Turnos Livianos de Servidores sobre Agenda ---
  listarTurnosReunion(
    reunionId: string
  ): Promise<import("../contracts").TurnoReunionItemDto[]> {
    return webApiRequest(
      `/agenda/${encodeURIComponent(reunionId)}/turnos`,
      { method: "GET", requireAuth: true, bypassCache: true }
    );
  },

  crearTurnoReunion(
    reunionId: string,
    payload: import("../contracts").CrearAsignacionTurnoDto
  ): Promise<import("../contracts").TurnoReunionItemDto> {
    return webApiRequest(
      `/agenda/${encodeURIComponent(reunionId)}/turnos`,
      { method: "POST", body: payload, requireAuth: true }
    );
  },

  copiarTurnosReunionAnterior(
    reunionId: string,
    grupoTareasId?: string | null
  ): Promise<import("../contracts").CopiarTurnosResultadoDto> {
    return webApiRequest(
      `/agenda/${encodeURIComponent(reunionId)}/turnos/copiar-anterior`,
      {
        method: "POST",
        body: grupoTareasId ? { grupoTareasId } : {},
        requireAuth: true
      }
    );
  },

  eliminarTurnoReunion(
    reunionId: string,
    turnoId: string
  ): Promise<{ ok: true }> {
    return webApiRequest(
      `/agenda/${encodeURIComponent(reunionId)}/turnos/${encodeURIComponent(turnoId)}`,
      { method: "DELETE", requireAuth: true }
    );
  },

  listarMisProximosTurnos(): Promise<
    import("../contracts").MiProximoTurnoItemDto[]
  > {
    return webApiRequest("/agenda/mis-turnos", {
      method: "GET",
      requireAuth: true,
      bypassCache: true
    });
  },

  responderMiTurno(
    turnoId: string,
    payload: import("../contracts").ResponderTurnoDto
  ): Promise<import("../contracts").MiProximoTurnoItemDto> {
    return webApiRequest(
      `/agenda/mis-turnos/${encodeURIComponent(turnoId)}/respuesta`,
      { method: "PATCH", body: payload, requireAuth: true }
    );
  },

  // --- Fase 15: Alertas por Ausencias Consecutivas ---
  listarAlertasAusencias(params?: {
    ambito?: import("../contracts").AmbitoAlertaAusenciaDto;
    ambitoId?: string;
  }): Promise<import("../contracts").AlertasAusenciasResponseDto> {
    const qs = new URLSearchParams();
    if (params?.ambito) qs.set("ambito", params.ambito);
    if (params?.ambitoId) qs.set("ambitoId", params.ambitoId);
    const qStr = qs.toString();
    return webApiRequest(`/alertas-ausencias${qStr ? `?${qStr}` : ""}`, {
      method: "GET",
      requireAuth: true,
      bypassCache: true
    });
  },

  gestionarAlertaAusencia(
    payload: import("../contracts").GestionarAlertaAusenciaDto
  ): Promise<{ ok: true; seguimientoId: string | null }> {
    return webApiRequest("/alertas-ausencias/gestionar", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  obtenerConfiguracionAusencias(): Promise<{
    umbralAusenciasConsecutivas: number;
  }> {
    return webApiRequest("/iglesias/configuracion/ausencias", {
      method: "GET",
      requireAuth: true,
      bypassCache: true
    });
  },

  actualizarConfiguracionAusencias(
    umbralAusenciasConsecutivas: number
  ): Promise<{ umbralAusenciasConsecutivas: number; mensaje: string }> {
    return webApiRequest("/iglesias/configuracion/ausencias", {
      method: "PATCH",
      body: { umbralAusenciasConsecutivas },
      requireAuth: true
    });
  },

  // --- Fase 16 (v2.10.0): Plantillas de Turnos, Ocurrencia Virtual y Delegación ---
  listarPlantillasTurnos(): Promise<
    import("../contracts").GrupoTareasTurnoDto[]
  > {
    return webApiRequest("/agenda/plantillas-turnos", {
      method: "GET",
      requireAuth: true,
      bypassCache: true
    });
  },

  crearGrupoTareasTurno(
    payload: import("../contracts").CrearGrupoTareasTurnoDto
  ): Promise<import("../contracts").GrupoTareasTurnoDto> {
    return webApiRequest("/agenda/plantillas-turnos/grupos", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarGrupoTareasTurno(
    grupoId: string,
    payload: import("../contracts").ActualizarGrupoTareasTurnoDto
  ): Promise<import("../contracts").GrupoTareasTurnoDto> {
    return webApiRequest(
      `/agenda/plantillas-turnos/grupos/${encodeURIComponent(grupoId)}`,
      { method: "PATCH", body: payload, requireAuth: true }
    );
  },

  eliminarGrupoTareasTurno(grupoId: string): Promise<{ ok: true }> {
    return webApiRequest(
      `/agenda/plantillas-turnos/grupos/${encodeURIComponent(grupoId)}`,
      { method: "DELETE", requireAuth: true }
    );
  },

  crearTareaTurnoPlantilla(
    grupoId: string,
    payload: import("../contracts").CrearTareaTurnoPlantillaDto
  ): Promise<import("../contracts").TareaTurnoPlantillaDto> {
    return webApiRequest(
      `/agenda/plantillas-turnos/grupos/${encodeURIComponent(grupoId)}/tareas`,
      { method: "POST", body: payload, requireAuth: true }
    );
  },

  actualizarTareaTurnoPlantilla(
    grupoId: string,
    tareaId: string,
    payload: import("../contracts").ActualizarTareaTurnoPlantillaDto
  ): Promise<import("../contracts").TareaTurnoPlantillaDto> {
    return webApiRequest(
      `/agenda/plantillas-turnos/grupos/${encodeURIComponent(grupoId)}/tareas/${encodeURIComponent(tareaId)}`,
      { method: "PATCH", body: payload, requireAuth: true }
    );
  },

  eliminarTareaTurnoPlantilla(
    grupoId: string,
    tareaId: string
  ): Promise<{ ok: true }> {
    return webApiRequest(
      `/agenda/plantillas-turnos/grupos/${encodeURIComponent(grupoId)}/tareas/${encodeURIComponent(tareaId)}`,
      { method: "DELETE", requireAuth: true }
    );
  },

  suscribirGruposCronograma(
    cronogramaId: string,
    grupoTareasIds: string[]
  ): Promise<{ cronogramaId: string; grupoTareasIds: string[] }> {
    return webApiRequest(
      `/agenda/cronogramas/${encodeURIComponent(cronogramaId)}/grupos-turnos`,
      { method: "PUT", body: { grupoTareasIds }, requireAuth: true }
    );
  },

  configurarTareasRutina(
    cronogramaId: string,
    grupoId: string,
    tareas: import("../contracts").TareaRutinaConfigItemDto[]
  ): Promise<{
    cronogramaId: string;
    grupoTareasId: string;
    tareas: import("../contracts").TareaRutinaConfigItemDto[];
  }> {
    return webApiRequest(
      `/agenda/cronogramas/${encodeURIComponent(cronogramaId)}/grupos-turnos/${encodeURIComponent(grupoId)}/tareas-config`,
      { method: "PUT", body: { tareas }, requireAuth: true }
    );
  },

  obtenerDetalleOcurrenciaTurnos(
    cronogramaId: string,
    fecha: string
  ): Promise<import("../contracts").DetalleTurnosReunionDto> {
    const qs = new URLSearchParams({ cronogramaId, fecha }).toString();
    return webApiRequest(`/agenda/ocurrencia?${qs}`, {
      method: "GET",
      requireAuth: true,
      bypassCache: true
    });
  },

  obtenerDetalleReunionTurnos(
    reunionId: string
  ): Promise<import("../contracts").DetalleTurnosReunionDto> {
    return webApiRequest(
      `/agenda/reuniones/${encodeURIComponent(reunionId)}/detalle-turnos`,
      { method: "GET", requireAuth: true, bypassCache: true }
    );
  },

  materializarOcurrenciaAgenda(
    cronogramaId: string,
    fecha: string
  ): Promise<{ id: string; creada: boolean }> {
    return webApiRequest("/agenda/ocurrencia/materializar", {
      method: "POST",
      body: { cronogramaId, fecha },
      requireAuth: true
    });
  },

  crearTurnoEnOcurrencia(
    payload: import("../contracts").CrearTurnoOcurrenciaDto
  ): Promise<import("../contracts").TurnoReunionItemDto> {
    return webApiRequest("/agenda/ocurrencia/turnos", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  agregarGrupoAReunion(
    reunionId: string,
    grupoId: string
  ): Promise<{ ok: true }> {
    return webApiRequest(
      `/agenda/${encodeURIComponent(reunionId)}/grupos-turnos/${encodeURIComponent(grupoId)}`,
      { method: "POST", requireAuth: true }
    );
  },

  quitarGrupoDeReunion(
    reunionId: string,
    grupoId: string
  ): Promise<{ ok: true }> {
    return webApiRequest(
      `/agenda/${encodeURIComponent(reunionId)}/grupos-turnos/${encodeURIComponent(grupoId)}`,
      { method: "DELETE", requireAuth: true }
    );
  },

  actualizarPermisoTurnosIntegrante(
    ministerioId: string,
    personaId: string,
    puedeGestionarTurnos: boolean
  ): Promise<{
    ministerioId: string;
    personaId: string;
    puedeGestionarTurnos: boolean;
    mensaje: string;
  }> {
    return webApiRequest(
      `/ministerios/${encodeURIComponent(ministerioId)}/integrantes/${encodeURIComponent(personaId)}/permiso-turnos`,
      { method: "PATCH", body: { puedeGestionarTurnos }, requireAuth: true }
    );
  },

  obtenerTurnosResumenMinisterio(
    ministerioId: string,
    params?: { desde?: string; hasta?: string }
  ): Promise<import("../contracts").MinisterioTurnosResumenResponseDto> {
    const qs = new URLSearchParams();
    if (params?.desde) qs.set("desde", params.desde);
    if (params?.hasta) qs.set("hasta", params.hasta);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return webApiRequest(
      `/ministerios/${encodeURIComponent(ministerioId)}/turnos-resumen${suffix}`,
      { method: "GET", requireAuth: true, bypassCache: true }
    );
  },

  // =========================================================================
  // Cancionero Congregacional y Setlists — Fase 17 (v2.12.0)
  // =========================================================================

  listarCanciones(params?: {
    q?: string;
    etiqueta?: string;
    tonalidad?: string;
    conAcordes?: boolean;
    page?: number;
    limit?: number;
  }): Promise<import("../contracts").ListarCancionesResponseDto> {
    const qs = new URLSearchParams();
    if (params?.q?.trim()) qs.set("q", params.q.trim());
    if (params?.etiqueta?.trim()) qs.set("etiqueta", params.etiqueta.trim());
    if (params?.tonalidad?.trim()) qs.set("tonalidad", params.tonalidad.trim());
    if (params?.conAcordes) qs.set("conAcordes", "true");
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return webApiRequest(`/canciones${suffix}`, {
      method: "GET",
      requireAuth: true
    });
  },

  obtenerCancion(
    id: string
  ): Promise<import("../contracts").CancionDetalleDto> {
    return webApiRequest(`/canciones/${encodeURIComponent(id)}`, {
      method: "GET",
      requireAuth: true
    });
  },

  crearCancion(
    payload: import("../contracts").CrearCancionDto
  ): Promise<import("../contracts").CancionDetalleDto> {
    return webApiRequest("/canciones", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  actualizarCancion(
    id: string,
    payload: import("../contracts").ActualizarCancionDto
  ): Promise<import("../contracts").CancionDetalleDto> {
    return webApiRequest(`/canciones/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: payload,
      requireAuth: true
    });
  },

  eliminarCancion(id: string): Promise<{ ok: true }> {
    return webApiRequest(`/canciones/${encodeURIComponent(id)}`, {
      method: "DELETE",
      requireAuth: true
    });
  },

  importarCancionesLote(
    payload: import("../contracts").ImportarCancionesLoteDto
  ): Promise<import("../contracts").ImportarCancionesLoteResponseDto> {
    return webApiRequest("/canciones/importar-lote", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  agregarCancionAOcurrencia(
    payload: import("../contracts").AgregarCancionReunionDto
  ): Promise<import("../contracts").AgregarCancionReunionResponseDto> {
    return webApiRequest("/agenda/ocurrencia/canciones", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  agregarCancionAReunion(
    reunionId: string,
    payload: import("../contracts").AgregarCancionReunionDto
  ): Promise<import("../contracts").AgregarCancionReunionResponseDto> {
    return webApiRequest(
      `/agenda/reuniones/${encodeURIComponent(reunionId)}/canciones`,
      { method: "POST", body: payload, requireAuth: true }
    );
  },

  actualizarCancionReunion(
    reunionId: string,
    itemId: string,
    payload: import("../contracts").ActualizarCancionReunionDto
  ): Promise<import("../contracts").ReunionCancionItemDto> {
    return webApiRequest(
      `/agenda/reuniones/${encodeURIComponent(reunionId)}/canciones/${encodeURIComponent(itemId)}`,
      { method: "PATCH", body: payload, requireAuth: true }
    );
  },

  reordenarSetlistReunion(
    reunionId: string,
    itemIds: string[]
  ): Promise<{ ok: true }> {
    return webApiRequest(
      `/agenda/reuniones/${encodeURIComponent(reunionId)}/canciones/reordenar`,
      { method: "PUT", body: { itemIds }, requireAuth: true }
    );
  },

  quitarCancionReunion(
    reunionId: string,
    itemId: string
  ): Promise<{ ok: true }> {
    return webApiRequest(
      `/agenda/reuniones/${encodeURIComponent(reunionId)}/canciones/${encodeURIComponent(itemId)}`,
      { method: "DELETE", requireAuth: true }
    );
  },

  exportarSetlistPdf(
    reunionId: string,
    params: {
      formato: import("../contracts").FormatoExportacionSetlistDto;
      modo: import("../contracts").ModoExportacionPdfDto;
      incluirNotas?: boolean;
      logoId?: string;
      tipografia?: import("../contracts").TipografiaPdfDto;
      tamanoFuente?: import("../contracts").TamanoFuentePdfDto;
      ajustarUnaPagina?: boolean;
    }
  ): Promise<{ blob: Blob; filename: string }> {
    const qs = new URLSearchParams();
    qs.set("formato", params.formato);
    qs.set("modo", params.modo);
    qs.set("incluirNotas", params.incluirNotas === false ? "false" : "true");
    if (params.logoId) qs.set("logoId", params.logoId);
    if (params.tipografia) qs.set("tipografia", params.tipografia);
    if (params.tamanoFuente) qs.set("tamanoFuente", params.tamanoFuente);
    qs.set(
      "ajustarUnaPagina",
      params.ajustarUnaPagina === false ? "false" : "true"
    );
    return webApiDownload(
      `/agenda/reuniones/${encodeURIComponent(reunionId)}/canciones/exportar-pdf?${qs.toString()}`
    );
  },

  exportarCancionSetlistPdf(
    reunionId: string,
    itemId: string,
    params: {
      modo: import("../contracts").ModoExportacionPdfDto;
      incluirNotas?: boolean;
      logoId?: string;
      tipografia?: import("../contracts").TipografiaPdfDto;
      tamanoFuente?: import("../contracts").TamanoFuentePdfDto;
      ajustarUnaPagina?: boolean;
    }
  ): Promise<{ blob: Blob; filename: string }> {
    const qs = new URLSearchParams();
    qs.set("modo", params.modo);
    qs.set("incluirNotas", params.incluirNotas === false ? "false" : "true");
    if (params.logoId) qs.set("logoId", params.logoId);
    if (params.tipografia) qs.set("tipografia", params.tipografia);
    if (params.tamanoFuente) qs.set("tamanoFuente", params.tamanoFuente);
    qs.set(
      "ajustarUnaPagina",
      params.ajustarUnaPagina === false ? "false" : "true"
    );
    return webApiDownload(
      `/agenda/reuniones/${encodeURIComponent(reunionId)}/canciones/${encodeURIComponent(itemId)}/exportar-pdf?${qs.toString()}`
    );
  },

  exportarCancioneroPdf(params: {
    modo: import("../contracts").ModoExportacionPdfDto;
    q?: string;
    etiqueta?: string;
    tonalidad?: string;
    conAcordes?: boolean;
    incluirIndice?: boolean;
    incluirNotas?: boolean;
    logoId?: string;
    tipografia?: import("../contracts").TipografiaPdfDto;
    tamanoFuente?: import("../contracts").TamanoFuentePdfDto;
    ajustarUnaPagina?: boolean;
  }): Promise<{ blob: Blob; filename: string }> {
    const qs = new URLSearchParams();
    qs.set("modo", params.modo);
    if (params.q?.trim()) qs.set("q", params.q.trim());
    if (params.etiqueta?.trim()) qs.set("etiqueta", params.etiqueta.trim());
    if (params.tonalidad?.trim()) qs.set("tonalidad", params.tonalidad.trim());
    if (params.conAcordes) qs.set("conAcordes", "true");
    qs.set("incluirIndice", params.incluirIndice === false ? "false" : "true");
    qs.set("incluirNotas", params.incluirNotas === false ? "false" : "true");
    if (params.logoId) qs.set("logoId", params.logoId);
    if (params.tipografia) qs.set("tipografia", params.tipografia);
    if (params.tamanoFuente) qs.set("tamanoFuente", params.tamanoFuente);
    qs.set(
      "ajustarUnaPagina",
      params.ajustarUnaPagina === false ? "false" : "true"
    );
    return webApiDownload(`/canciones/exportar-pdf?${qs.toString()}`);
  },

  exportarCancionIndividualPdf(
    cancionId: string,
    params: {
      modo: import("../contracts").ModoExportacionPdfDto;
      tonalidadDestino?: string | null;
      incluirNotas?: boolean;
      logoId?: string;
      tipografia?: import("../contracts").TipografiaPdfDto;
      tamanoFuente?: import("../contracts").TamanoFuentePdfDto;
      ajustarUnaPagina?: boolean;
    }
  ): Promise<{ blob: Blob; filename: string }> {
    const qs = new URLSearchParams();
    qs.set("modo", params.modo);
    if (params.tonalidadDestino?.trim()) {
      qs.set("tonalidadDestino", params.tonalidadDestino.trim());
    }
    qs.set("incluirNotas", params.incluirNotas === false ? "false" : "true");
    if (params.logoId) qs.set("logoId", params.logoId);
    if (params.tipografia) qs.set("tipografia", params.tipografia);
    if (params.tamanoFuente) qs.set("tamanoFuente", params.tamanoFuente);
    qs.set(
      "ajustarUnaPagina",
      params.ajustarUnaPagina === false ? "false" : "true"
    );
    return webApiDownload(
      `/canciones/${encodeURIComponent(cancionId)}/exportar-pdf?${qs.toString()}`
    );
  },

  // =========================================================================
  // Centro de Notificaciones Híbrido (Fase 19 / v2.14.0)
  // =========================================================================
  obtenerBandejaNotificaciones(): Promise<
    import("../contracts").BandejaNotificacionesDto
  > {
    return webApiRequest<import("../contracts").BandejaNotificacionesDto>(
      "/notificaciones/bandeja",
      {
        method: "GET",
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  marcarNotificacionLeida(id: string): Promise<{ ok: true }> {
    return webApiRequest<{ ok: true }>(
      `/notificaciones/${encodeURIComponent(id)}/leer`,
      {
        method: "PATCH",
        requireAuth: true
      }
    );
  },

  marcarTodasNotificacionesLeidas(): Promise<{ actualizadas: number }> {
    return webApiRequest<{ actualizadas: number }>(
      "/notificaciones/leer-todas",
      {
        method: "POST",
        requireAuth: true
      }
    );
  },

  archivarNotificacion(id: string): Promise<{ ok: true }> {
    return webApiRequest<{ ok: true }>(
      `/notificaciones/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        requireAuth: true
      }
    );
  },

  enviarNotificacionPastoral(
    payload: import("../contracts").EnviarNotificacionPastoralDto
  ): Promise<import("../contracts").EnviarNotificacionPastoralResponseDto> {
    return webApiRequest<
      import("../contracts").EnviarNotificacionPastoralResponseDto
    >("/notificaciones/enviar", {
      method: "POST",
      body: payload,
      requireAuth: true
    });
  },

  // =========================================================================
  // Plan de Lectura Anual Personal (Fase 20 / v2.15.0)
  // =========================================================================
  obtenerResumenPlanLectura(
    anio?: number
  ): Promise<import("../contracts").PlanLecturaResumenResponseDto> {
    const qs = anio ? `?anio=${encodeURIComponent(String(anio))}` : "";
    return webApiRequest<import("../contracts").PlanLecturaResumenResponseDto>(
      `/plan-lectura/resumen${qs}`,
      {
        method: "GET",
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  obtenerMesPlanLectura(
    mes: number,
    anio?: number
  ): Promise<import("../contracts").PlanLecturaMesResponseDto> {
    const params = new URLSearchParams({ mes: String(mes) });
    if (anio) params.set("anio", String(anio));
    return webApiRequest<import("../contracts").PlanLecturaMesResponseDto>(
      `/plan-lectura/mes?${params.toString()}`,
      {
        method: "GET",
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  actualizarProgresoPlanLectura(
    payload: import("../contracts").ActualizarProgresoLecturaDto
  ): Promise<import("../contracts").ActualizarProgresoLecturaResponseDto> {
    return webApiRequest<
      import("../contracts").ActualizarProgresoLecturaResponseDto
    >("/plan-lectura/progreso", {
      method: "PUT",
      body: payload,
      requireAuth: true
    });
  },

  actualizarPreferenciasPlanLectura(
    payload: import("../contracts").ActualizarPreferenciaLecturaDto
  ): Promise<import("../contracts").PlanLecturaPreferenciaDto> {
    return webApiRequest<import("../contracts").PlanLecturaPreferenciaDto>(
      "/plan-lectura/preferencias",
      {
        method: "PATCH",
        body: payload,
        requireAuth: true
      }
    );
  },

  // =========================================================================
  // Portal de Miembros (Fase 21 / v2.17.0)
  // =========================================================================
  obtenerPortalInicio(): Promise<
    import("../contracts").PortalInicioResponseDto
  > {
    return webApiRequest<import("../contracts").PortalInicioResponseDto>(
      "/portal/inicio",
      {
        method: "GET",
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  obtenerPortalAgenda(params?: {
    desde?: string;
    hasta?: string;
    mes?: string;
    soloSuscripciones?: boolean;
  }): Promise<import("../contracts").PortalAgendaResponseDto> {
    const qs = new URLSearchParams();
    if (params?.desde) qs.set("desde", params.desde);
    if (params?.hasta) qs.set("hasta", params.hasta);
    if (params?.mes) qs.set("mes", params.mes);
    if (params?.soloSuscripciones) qs.set("soloSuscripciones", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return webApiRequest<import("../contracts").PortalAgendaResponseDto>(
      `/portal/agenda${suffix}`,
      {
        method: "GET",
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  listarSuscripcionesAgendaPortal(): Promise<
    import("../contracts").PortalSuscripcionesResponseDto
  > {
    return webApiRequest<import("../contracts").PortalSuscripcionesResponseDto>(
      "/portal/agenda/suscripciones",
      {
        method: "GET",
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  actualizarSuscripcionAgendaPortal(
    payload: import("../contracts").ActualizarSuscripcionAgendaPortalDto
  ): Promise<{ claveObjetivo: string; suscripto: boolean; recibirPush: boolean }> {
    return webApiRequest("/portal/agenda/suscripciones", {
      method: "PUT",
      body: payload,
      requireAuth: true
    });
  },

  listarAnunciosMinisterio(
    ministerioId: string
  ): Promise<import("../contracts").AnuncioIglesiaDto[]> {
    return webApiRequest<import("../contracts").AnuncioIglesiaDto[]>(
      `/portal/anuncios/ministerio/${encodeURIComponent(ministerioId)}`,
      {
        method: "GET",
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  listarCronogramasPublicosPortalAdmin(): Promise<
    import("../contracts").CronogramaPublicoPortalDto[]
  > {
    return webApiRequest<import("../contracts").CronogramaPublicoPortalDto[]>(
      "/portal/admin/cronogramas-publicos",
      {
        method: "GET",
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  subirImagenAnuncioPortalAdmin(
    anuncioId: string,
    variante: "web" | "mobile",
    archivo: File
  ): Promise<import("../contracts").AnuncioIglesiaDto> {
    const formData = new FormData();
    formData.append("archivo", archivo);
    return webApiRequest<import("../contracts").AnuncioIglesiaDto>(
      `/portal/admin/anuncios/${encodeURIComponent(anuncioId)}/imagen?variante=${variante}`,
      {
        method: "POST",
        body: formData,
        requireAuth: true
      }
    );
  },

  eliminarImagenAnuncioPortalAdmin(
    anuncioId: string,
    variante: "web" | "mobile"
  ): Promise<import("../contracts").AnuncioIglesiaDto> {
    return webApiRequest<import("../contracts").AnuncioIglesiaDto>(
      `/portal/admin/anuncios/${encodeURIComponent(anuncioId)}/imagen?variante=${variante}`,
      {
        method: "DELETE",
        requireAuth: true
      }
    );
  },

  // Acompañamiento Pastoral (RN-06 — siempre bypassCache: true)
  crearSolicitudAcompanamiento(
    payload: import("../contracts").CrearSolicitudAcompanamientoDto
  ): Promise<import("../contracts").MiSolicitudAcompanamientoDto> {
    return webApiRequest<import("../contracts").MiSolicitudAcompanamientoDto>(
      "/portal/acompanamiento",
      {
        method: "POST",
        body: payload,
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  listarMisSolicitudesAcompanamiento(): Promise<
    import("../contracts").MiSolicitudAcompanamientoDto[]
  > {
    return webApiRequest<import("../contracts").MiSolicitudAcompanamientoDto[]>(
      "/portal/acompanamiento/mis-solicitudes",
      {
        method: "GET",
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  listarSolicitudesAcompanamientoPastoral(
    estado?: import("../contracts").EstadoSolicitudAcompanamientoDto
  ): Promise<import("../contracts").SolicitudAcompanamientoPastoralDto[]> {
    const qs = estado ? `?estado=${encodeURIComponent(estado)}` : "";
    return webApiRequest<
      import("../contracts").SolicitudAcompanamientoPastoralDto[]
    >(`/acompanamiento-pastoral${qs}`, {
      method: "GET",
      requireAuth: true,
      bypassCache: true
    });
  },

  actualizarEstadoSolicitudAcompanamiento(
    id: string,
    estado: import("../contracts").EstadoSolicitudAcompanamientoDto
  ): Promise<{
    id: string;
    estado: import("../contracts").EstadoSolicitudAcompanamientoDto;
    atendidaEn: string | null;
  }> {
    return webApiRequest(
      `/acompanamiento-pastoral/${encodeURIComponent(id)}/estado`,
      {
        method: "PATCH",
        body: { estado },
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  obtenerPortalInfo(): Promise<import("../contracts").PortalInfoResponseDto> {
    return webApiRequest<import("../contracts").PortalInfoResponseDto>(
      "/portal/info",
      {
        method: "GET",
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  listarAnunciosPortalAdmin(): Promise<
    import("../contracts").AnuncioIglesiaDto[]
  > {
    return webApiRequest<import("../contracts").AnuncioIglesiaDto[]>(
      "/portal/admin/anuncios",
      {
        method: "GET",
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  crearAnuncioPortalAdmin(
    payload: import("../contracts").CrearAnuncioIglesiaDto
  ): Promise<import("../contracts").AnuncioIglesiaDto> {
    return webApiRequest<import("../contracts").AnuncioIglesiaDto>(
      "/portal/admin/anuncios",
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
    );
  },

  actualizarAnuncioPortalAdmin(
    id: string,
    payload: import("../contracts").ActualizarAnuncioIglesiaDto
  ): Promise<import("../contracts").AnuncioIglesiaDto> {
    return webApiRequest<import("../contracts").AnuncioIglesiaDto>(
      `/portal/admin/anuncios/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: payload,
        requireAuth: true
      }
    );
  },

  eliminarAnuncioPortalAdmin(id: string): Promise<{ ok: true }> {
    return webApiRequest<{ ok: true }>(
      `/portal/admin/anuncios/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        requireAuth: true
      }
    );
  },

  listarContactosPortalAdmin(): Promise<
    import("../contracts").ContactoIglesiaDto[]
  > {
    return webApiRequest<import("../contracts").ContactoIglesiaDto[]>(
      "/portal/admin/contactos",
      {
        method: "GET",
        requireAuth: true,
        bypassCache: true
      }
    );
  },

  crearContactoPortalAdmin(
    payload: import("../contracts").CrearContactoIglesiaDto
  ): Promise<import("../contracts").ContactoIglesiaDto> {
    return webApiRequest<import("../contracts").ContactoIglesiaDto>(
      "/portal/admin/contactos",
      {
        method: "POST",
        body: payload,
        requireAuth: true
      }
    );
  },

  actualizarContactoPortalAdmin(
    id: string,
    payload: import("../contracts").ActualizarContactoIglesiaDto
  ): Promise<import("../contracts").ContactoIglesiaDto> {
    return webApiRequest<import("../contracts").ContactoIglesiaDto>(
      `/portal/admin/contactos/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: payload,
        requireAuth: true
      }
    );
  },

  eliminarContactoPortalAdmin(id: string): Promise<{ ok: true }> {
    return webApiRequest<{ ok: true }>(
      `/portal/admin/contactos/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        requireAuth: true
      }
    );
  },

  actualizarInfoPortalAdmin(
    payload: import("../contracts").InfoPortalIglesiaDto
  ): Promise<import("../contracts").InfoPortalIglesiaDto> {
    return webApiRequest<import("../contracts").InfoPortalIglesiaDto>(
      "/portal/admin/info",
      {
        method: "PATCH",
        body: payload,
        requireAuth: true
      }
    );
  }
};
