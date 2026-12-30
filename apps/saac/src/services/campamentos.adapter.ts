import { apiRequest } from "@/services/api-client";
import type {
  ActividadCronogramaCampamentoDto,
  ActualizarActividadCronogramaCampamentoInputDto,
  ActualizarCampamentoInputDto,
  ActualizarCategoriaActividadCampamentoInputDto,
  ActualizarConfigCronogramaInputDto,
  ActualizarEmergenciaCampamentoInputDto,
  ActualizarEquipoCampamentoInputDto,
  ActualizarGrupoCampamentoInputDto,
  ActualizarHabitacionInscripcionInputDto,
  ActualizarIdentidadInscripcionInputDto,
  ActualizarInscripcionCampamentoInputDto,
  ActualizarLienzoMapaInputDto,
  ActualizarPinMapaInputDto,
  ActualizarPlanCuotasCampamentoInputDto,
  ActualizarSaludInscripcionInputDto,
  ActualizarTarifaDiferenciadaInputDto,
  ActualizarTarifaInscripcionInputDto,
  ActualizarVehiculoCampamentoInputDto,
  AnularPagoCampamentoInputDto,
  AsignarEquipoCampamentoInputDto,
  AsignarGrupoCampamentoInputDto,
  AsignarPasajeroVehiculoInputDto,
  AsignarPasajerosLoteVehiculoInputDto,
  AsignarPlanCuotasMasivoInputDto,
  AsignarTarifaMasivaInputDto,
  AuthResponseDto,
  CampamentoDto,
  CampamentoListItem,
  CategoriaActividadCampamentoDto,
  ClonarCampamentoResultadoDto,
  ClonarEstructuraCampamentoInputDto,
  CrearActividadCronogramaCampamentoInputDto,
  CrearCampamentoInputDto,
  CrearCategoriaActividadCampamentoInputDto,
  CrearGrupoCampamentoInputDto,
  CrearInscripcionFlexibleInputDto,
  CrearInvitacionExternaCampamentoInputDto,
  CrearMovimientoCajaExtendidoInputDto,
  CrearPagoCampamentoInputDto,
  CrearPinMapaInputDto,
  CrearPlanCuotasCampamentoInputDto,
  CrearTarifaDiferenciadaInputDto,
  CrearVehiculoCampamentoInputDto,
  EmergenciaInfo,
  EquipoCampamentoDetalle,
  EstadoCampamentoDto,
  GrupoCampamentoDto,
  GrupoConIntegrantes,
  ImportarInscripcionesLoteInputDto,
  ImportarLoteResultado,
  InscripcionDetalle,
  InvitacionExternaCampamentoDto,
  InvitacionExternaPublicaDto,
  MapaPredioPinDto,
  MapaPredioResponseDto,
  MovimientoCajaCampamentoDto,
  PagoCampamentoDto,
  PaseListaVehiculoInputDto,
  PersonaDisponibleCampamentoDto,
  PlanCuotasCampamentoDto,
  ReporteCocinaDto,
  ReporteFinancieroDto,
  ReporteHabitacionesDto,
  ReporteMedicoDto,
  ReporteSeguroDto,
  ResumenFinancieroCampamentoDto,
  TarifaDiferenciadaCampamentoDto,
  TramoVehiculoCampamentoDto,
  VehiculoConAvisosDto,
  VehiculoConPasajeros
} from "@/types/campamentos";

export interface UsuarioIglesiaActivoItem {
  id: string;
  email: string;
  rol: string;
  esAncianoOPastor: boolean;
  avatarUrl: string | null;
}

/**
 * Adapter HTTP centralizado hacia `/api/v1/campamentos/*` en `apps/api`.
 * Cero dependencias directas de `apps/api`, Prisma ni tablas confidenciales RN-06.
 */
export const campamentosAdapter = {
  // --- Campamentos CRUD & Configuración ---
  listar(): Promise<CampamentoListItem[]> {
    return apiRequest<CampamentoListItem[]>("/campamentos");
  },

  obtener(campamentoId: string): Promise<CampamentoDto> {
    return apiRequest<CampamentoDto>(`/campamentos/${campamentoId}`);
  },

  crear(datos: CrearCampamentoInputDto): Promise<CampamentoDto> {
    return apiRequest<CampamentoDto>("/campamentos", {
      method: "POST",
      body: datos
    });
  },

  clonar(
    campamentoOrigenId: string,
    datos: ClonarEstructuraCampamentoInputDto
  ): Promise<ClonarCampamentoResultadoDto> {
    return apiRequest<ClonarCampamentoResultadoDto>(
      `/campamentos/${campamentoOrigenId}/clonar`,
      {
        method: "POST",
        body: datos
      }
    );
  },

  // --- Mapa del Predio ---
  obtenerMapa(campamentoId: string): Promise<MapaPredioResponseDto> {
    return apiRequest<MapaPredioResponseDto>(`/campamentos/${campamentoId}/mapa`);
  },

  actualizarLienzoMapa(
    campamentoId: string,
    datos: ActualizarLienzoMapaInputDto
  ): Promise<MapaPredioResponseDto> {
    return apiRequest<MapaPredioResponseDto>(
      `/campamentos/${campamentoId}/mapa/lienzo`,
      { method: "PATCH", body: datos }
    );
  },

  subirMapaImagen(
    campamentoId: string,
    archivo: File
  ): Promise<MapaPredioResponseDto> {
    const form = new FormData();
    form.append("archivo", archivo);
    return apiRequest<MapaPredioResponseDto>(
      `/campamentos/${campamentoId}/mapa/imagen`,
      { method: "POST", body: form }
    );
  },

  eliminarMapaImagen(
    campamentoId: string,
    limpiarPines = false
  ): Promise<MapaPredioResponseDto> {
    const qs = limpiarPines ? "?limpiarPines=true" : "";
    return apiRequest<MapaPredioResponseDto>(
      `/campamentos/${campamentoId}/mapa/imagen${qs}`,
      { method: "DELETE" }
    );
  },

  crearPinMapa(
    campamentoId: string,
    datos: CrearPinMapaInputDto
  ): Promise<MapaPredioPinDto> {
    return apiRequest<MapaPredioPinDto>(
      `/campamentos/${campamentoId}/mapa/pines`,
      { method: "POST", body: datos }
    );
  },

  actualizarPinMapa(
    campamentoId: string,
    pinId: string,
    datos: ActualizarPinMapaInputDto
  ): Promise<MapaPredioPinDto> {
    return apiRequest<MapaPredioPinDto>(
      `/campamentos/${campamentoId}/mapa/pines/${pinId}`,
      { method: "PATCH", body: datos }
    );
  },

  eliminarPinMapa(
    campamentoId: string,
    pinId: string
  ): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/mapa/pines/${pinId}`,
      { method: "DELETE" }
    );
  },

  actualizar(
    campamentoId: string,
    datos: ActualizarCampamentoInputDto
  ): Promise<CampamentoDto> {
    return apiRequest<CampamentoDto>(`/campamentos/${campamentoId}`, {
      method: "PATCH",
      body: datos
    });
  },

  cambiarEstado(
    campamentoId: string,
    estado: EstadoCampamentoDto
  ): Promise<CampamentoDto> {
    return apiRequest<CampamentoDto>(`/campamentos/${campamentoId}/estado`, {
      method: "PATCH",
      body: { estado }
    });
  },

  eliminar(campamentoId: string): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(`/campamentos/${campamentoId}`, {
      method: "DELETE"
    });
  },

  obtenerEmergencia(campamentoId: string): Promise<EmergenciaInfo | null> {
    return apiRequest<EmergenciaInfo | null>(
      `/campamentos/${campamentoId}/emergencia`
    );
  },

  actualizarEmergencia(
    campamentoId: string,
    datos: ActualizarEmergenciaCampamentoInputDto
  ): Promise<CampamentoDto> {
    return apiRequest<CampamentoDto>(
      `/campamentos/${campamentoId}/emergencia`,
      {
        method: "PATCH",
        body: datos
      }
    );
  },

  // --- Equipo e invitaciones externas ---
  listarUsuariosActivosIglesia(): Promise<UsuarioIglesiaActivoItem[]> {
    return apiRequest<UsuarioIglesiaActivoItem[]>("/auth/usuarios-activos", {
      silentForbidden: true
    });
  },

  listarEquipo(campamentoId: string): Promise<EquipoCampamentoDetalle[]> {
    return apiRequest<EquipoCampamentoDetalle[]>(
      `/campamentos/${campamentoId}/equipo`
    );
  },

  asignarEquipo(
    campamentoId: string,
    datos: AsignarEquipoCampamentoInputDto
  ): Promise<EquipoCampamentoDetalle> {
    return apiRequest<EquipoCampamentoDetalle>(
      `/campamentos/${campamentoId}/equipo`,
      { method: "POST", body: datos }
    );
  },

  actualizarEquipo(
    campamentoId: string,
    usuarioId: string,
    datos: ActualizarEquipoCampamentoInputDto
  ): Promise<EquipoCampamentoDetalle> {
    return apiRequest<EquipoCampamentoDetalle>(
      `/campamentos/${campamentoId}/equipo/${usuarioId}`,
      { method: "PATCH", body: datos }
    );
  },

  quitarEquipo(campamentoId: string, usuarioId: string): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/equipo/${usuarioId}`,
      { method: "DELETE" }
    );
  },

  listarInvitaciones(
    campamentoId: string
  ): Promise<InvitacionExternaCampamentoDto[]> {
    return apiRequest<InvitacionExternaCampamentoDto[]>(
      `/campamentos/${campamentoId}/invitaciones-externas`
    );
  },

  crearInvitacion(
    campamentoId: string,
    datos: CrearInvitacionExternaCampamentoInputDto
  ): Promise<InvitacionExternaCampamentoDto & { token: string }> {
    return apiRequest<InvitacionExternaCampamentoDto & { token: string }>(
      `/campamentos/${campamentoId}/invitaciones-externas`,
      { method: "POST", body: datos }
    );
  },

  revocarInvitacion(
    campamentoId: string,
    invitacionId: string
  ): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/invitaciones-externas/${invitacionId}`,
      { method: "DELETE" }
    );
  },

  obtenerInvitacionPublica(token: string): Promise<InvitacionExternaPublicaDto> {
    return apiRequest<InvitacionExternaPublicaDto>(
      `/campamentos/invitaciones/${encodeURIComponent(token.trim())}`,
      { requireAuth: false }
    );
  },

  aceptarInvitacionPublica(
    token: string,
    payload: { nombre?: string; password?: string }
  ): Promise<AuthResponseDto> {
    return apiRequest<AuthResponseDto>(
      `/campamentos/invitaciones/${encodeURIComponent(token.trim())}/aceptar`,
      {
        method: "POST",
        body: payload,
        requireAuth: false
      }
    );
  },

  // --- Personas disponibles e Inscripciones ---
  buscarPersonasDisponibles(
    campamentoId: string,
    q?: string
  ): Promise<PersonaDisponibleCampamentoDto[]> {
    const qs = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
    return apiRequest<PersonaDisponibleCampamentoDto[]>(
      `/campamentos/${campamentoId}/personas-disponibles${qs}`
    );
  },

  listarInscripciones(campamentoId: string): Promise<InscripcionDetalle[]> {
    return apiRequest<InscripcionDetalle[]>(
      `/campamentos/${campamentoId}/inscripciones`
    );
  },

  crearInscripcion(
    campamentoId: string,
    datos: CrearInscripcionFlexibleInputDto
  ): Promise<InscripcionDetalle> {
    return apiRequest<InscripcionDetalle>(
      `/campamentos/${campamentoId}/inscripciones`,
      { method: "POST", body: datos }
    );
  },

  importarLote(
    campamentoId: string,
    datos: ImportarInscripcionesLoteInputDto
  ): Promise<ImportarLoteResultado> {
    return apiRequest<ImportarLoteResultado>(
      `/campamentos/${campamentoId}/inscripciones/importar`,
      { method: "POST", body: datos }
    );
  },

  actualizarInscripcion(
    campamentoId: string,
    inscripcionId: string,
    datos: ActualizarInscripcionCampamentoInputDto
  ): Promise<InscripcionDetalle> {
    return apiRequest<InscripcionDetalle>(
      `/campamentos/${campamentoId}/inscripciones/${inscripcionId}`,
      { method: "PATCH", body: datos }
    );
  },

  actualizarIdentidad(
    campamentoId: string,
    inscripcionId: string,
    datos: ActualizarIdentidadInscripcionInputDto
  ): Promise<InscripcionDetalle> {
    return apiRequest<InscripcionDetalle>(
      `/campamentos/${campamentoId}/inscripciones/${inscripcionId}/identidad`,
      { method: "PATCH", body: datos }
    );
  },

  actualizarSalud(
    campamentoId: string,
    inscripcionId: string,
    datos: ActualizarSaludInscripcionInputDto
  ): Promise<InscripcionDetalle> {
    return apiRequest<InscripcionDetalle>(
      `/campamentos/${campamentoId}/inscripciones/${inscripcionId}/salud`,
      { method: "PATCH", body: datos }
    );
  },

  actualizarHabitacion(
    campamentoId: string,
    inscripcionId: string,
    datos: ActualizarHabitacionInscripcionInputDto
  ): Promise<InscripcionDetalle> {
    return apiRequest<InscripcionDetalle>(
      `/campamentos/${campamentoId}/inscripciones/${inscripcionId}/habitacion`,
      { method: "PATCH", body: datos }
    );
  },

  // --- Finanzas ---
  obtenerResumenFinanciero(
    campamentoId: string
  ): Promise<ResumenFinancieroCampamentoDto> {
    return apiRequest<ResumenFinancieroCampamentoDto>(
      `/campamentos/${campamentoId}/finanzas/resumen`
    );
  },

  listarPagos(campamentoId: string): Promise<PagoCampamentoDto[]> {
    return apiRequest<PagoCampamentoDto[]>(`/campamentos/${campamentoId}/pagos`);
  },

  registrarPago(
    campamentoId: string,
    datos: CrearPagoCampamentoInputDto
  ): Promise<PagoCampamentoDto> {
    return apiRequest<PagoCampamentoDto>(`/campamentos/${campamentoId}/pagos`, {
      method: "POST",
      body: datos
    });
  },

  anularPago(
    campamentoId: string,
    pagoId: string,
    datos: AnularPagoCampamentoInputDto
  ): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/pagos/${pagoId}`,
      { method: "DELETE", body: datos }
    );
  },

  listarMovimientos(
    campamentoId: string
  ): Promise<MovimientoCajaCampamentoDto[]> {
    return apiRequest<MovimientoCajaCampamentoDto[]>(
      `/campamentos/${campamentoId}/movimientos`
    );
  },

  registrarMovimiento(
    campamentoId: string,
    datos: CrearMovimientoCajaExtendidoInputDto
  ): Promise<MovimientoCajaCampamentoDto> {
    return apiRequest<MovimientoCajaCampamentoDto>(
      `/campamentos/${campamentoId}/movimientos`,
      { method: "POST", body: datos }
    );
  },

  eliminarMovimiento(
    campamentoId: string,
    movimientoId: string
  ): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/movimientos/${movimientoId}`,
      { method: "DELETE" }
    );
  },

  listarPlanesCuotas(campamentoId: string): Promise<PlanCuotasCampamentoDto[]> {
    return apiRequest<PlanCuotasCampamentoDto[]>(
      `/campamentos/${campamentoId}/planes-cuotas`
    );
  },

  crearPlanCuotas(
    campamentoId: string,
    datos: CrearPlanCuotasCampamentoInputDto
  ): Promise<PlanCuotasCampamentoDto> {
    return apiRequest<PlanCuotasCampamentoDto>(
      `/campamentos/${campamentoId}/planes-cuotas`,
      { method: "POST", body: datos }
    );
  },

  actualizarPlanCuotas(
    campamentoId: string,
    planId: string,
    datos: ActualizarPlanCuotasCampamentoInputDto
  ): Promise<PlanCuotasCampamentoDto> {
    return apiRequest<PlanCuotasCampamentoDto>(
      `/campamentos/${campamentoId}/planes-cuotas/${planId}`,
      { method: "PATCH", body: datos }
    );
  },

  eliminarPlanCuotas(
    campamentoId: string,
    planId: string
  ): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/planes-cuotas/${planId}`,
      { method: "DELETE" }
    );
  },

  asignarPlanCuotas(
    campamentoId: string,
    datos: AsignarPlanCuotasMasivoInputDto
  ): Promise<{ actualizadas: number }> {
    return apiRequest<{ actualizadas: number }>(
      `/campamentos/${campamentoId}/planes-cuotas/asignar`,
      { method: "POST", body: datos }
    );
  },

  listarTarifas(campamentoId: string): Promise<TarifaDiferenciadaCampamentoDto[]> {
    return apiRequest<TarifaDiferenciadaCampamentoDto[]>(
      `/campamentos/${campamentoId}/tarifas`
    );
  },

  crearTarifa(
    campamentoId: string,
    datos: CrearTarifaDiferenciadaInputDto
  ): Promise<TarifaDiferenciadaCampamentoDto> {
    return apiRequest<TarifaDiferenciadaCampamentoDto>(
      `/campamentos/${campamentoId}/tarifas`,
      { method: "POST", body: datos }
    );
  },

  actualizarTarifa(
    campamentoId: string,
    tarifaId: string,
    datos: ActualizarTarifaDiferenciadaInputDto
  ): Promise<TarifaDiferenciadaCampamentoDto> {
    return apiRequest<TarifaDiferenciadaCampamentoDto>(
      `/campamentos/${campamentoId}/tarifas/${tarifaId}`,
      { method: "PATCH", body: datos }
    );
  },

  eliminarTarifa(
    campamentoId: string,
    tarifaId: string
  ): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/tarifas/${tarifaId}`,
      { method: "DELETE" }
    );
  },

  actualizarTarifaInscripcion(
    campamentoId: string,
    inscripcionId: string,
    datos: ActualizarTarifaInscripcionInputDto
  ): Promise<InscripcionDetalle> {
    return apiRequest<InscripcionDetalle>(
      `/campamentos/${campamentoId}/inscripciones/${inscripcionId}/tarifa`,
      { method: "PATCH", body: datos }
    );
  },

  asignarTarifaMasiva(
    campamentoId: string,
    datos: AsignarTarifaMasivaInputDto
  ): Promise<{ actualizadas: number }> {
    return apiRequest<{ actualizadas: number }>(
      `/campamentos/${campamentoId}/inscripciones/tarifa-masiva`,
      { method: "PATCH", body: datos }
    );
  },

  // --- Grupos N:M ---
  listarGrupos(campamentoId: string): Promise<GrupoConIntegrantes[]> {
    return apiRequest<GrupoConIntegrantes[]>(
      `/campamentos/${campamentoId}/grupos`
    );
  },

  crearGrupo(
    campamentoId: string,
    datos: CrearGrupoCampamentoInputDto
  ): Promise<GrupoCampamentoDto> {
    return apiRequest<GrupoCampamentoDto>(
      `/campamentos/${campamentoId}/grupos`,
      { method: "POST", body: datos }
    );
  },

  actualizarGrupo(
    campamentoId: string,
    grupoId: string,
    datos: ActualizarGrupoCampamentoInputDto
  ): Promise<GrupoCampamentoDto> {
    return apiRequest<GrupoCampamentoDto>(
      `/campamentos/${campamentoId}/grupos/${grupoId}`,
      { method: "PATCH", body: datos }
    );
  },

  eliminarGrupo(
    campamentoId: string,
    grupoId: string
  ): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/grupos/${grupoId}`,
      { method: "DELETE" }
    );
  },

  asignarGrupo(
    campamentoId: string,
    datos: AsignarGrupoCampamentoInputDto
  ): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/grupos/asignaciones`,
      { method: "POST", body: datos }
    );
  },

  quitarDeGrupo(
    campamentoId: string,
    grupoId: string,
    inscripcionId: string
  ): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/grupos/${grupoId}/integrantes/${inscripcionId}`,
      { method: "DELETE" }
    );
  },

  // --- Vehículos y Pase de Lista ---
  listarVehiculos(campamentoId: string): Promise<VehiculoConPasajeros[]> {
    return apiRequest<VehiculoConPasajeros[]>(
      `/campamentos/${campamentoId}/vehiculos`
    );
  },

  crearVehiculo(
    campamentoId: string,
    datos: CrearVehiculoCampamentoInputDto
  ): Promise<VehiculoConAvisosDto> {
    return apiRequest<VehiculoConAvisosDto>(
      `/campamentos/${campamentoId}/vehiculos`,
      { method: "POST", body: datos }
    );
  },

  actualizarVehiculo(
    campamentoId: string,
    vehiculoId: string,
    datos: ActualizarVehiculoCampamentoInputDto
  ): Promise<VehiculoConAvisosDto> {
    return apiRequest<VehiculoConAvisosDto>(
      `/campamentos/${campamentoId}/vehiculos/${vehiculoId}`,
      { method: "PATCH", body: datos }
    );
  },

  eliminarVehiculo(
    campamentoId: string,
    vehiculoId: string
  ): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/vehiculos/${vehiculoId}`,
      { method: "DELETE" }
    );
  },

  asignarPasajero(
    campamentoId: string,
    datos: AsignarPasajeroVehiculoInputDto
  ): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/vehiculos/pasajeros`,
      { method: "POST", body: datos }
    );
  },

  asignarPasajerosLote(
    campamentoId: string,
    vehiculoId: string,
    datos: AsignarPasajerosLoteVehiculoInputDto
  ): Promise<{ asignados: number; trasladados: number }> {
    return apiRequest<{ asignados: number; trasladados: number }>(
      `/campamentos/${campamentoId}/vehiculos/${vehiculoId}/pasajeros/lote`,
      { method: "POST", body: datos }
    );
  },

  quitarPasajero(
    campamentoId: string,
    vehiculoId: string,
    inscripcionId: string,
    tramo?: TramoVehiculoCampamentoDto
  ): Promise<{ ok: true }> {
    const qs = tramo ? `?tramo=${encodeURIComponent(tramo)}` : "";
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/vehiculos/${vehiculoId}/pasajeros/${inscripcionId}${qs}`,
      { method: "DELETE" }
    );
  },

  actualizarPaseLista(
    campamentoId: string,
    vehiculoId: string,
    datos: PaseListaVehiculoInputDto
  ): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/vehiculos/${vehiculoId}/pase-lista`,
      { method: "PATCH", body: datos }
    );
  },

  // --- Cronograma ---
  listarCategoriasCronograma(
    campamentoId: string
  ): Promise<CategoriaActividadCampamentoDto[]> {
    return apiRequest<CategoriaActividadCampamentoDto[]>(
      `/campamentos/${campamentoId}/cronograma/categorias`
    );
  },

  crearCategoriaCronograma(
    campamentoId: string,
    datos: CrearCategoriaActividadCampamentoInputDto
  ): Promise<CategoriaActividadCampamentoDto> {
    return apiRequest<CategoriaActividadCampamentoDto>(
      `/campamentos/${campamentoId}/cronograma/categorias`,
      { method: "POST", body: datos }
    );
  },

  actualizarCategoriaCronograma(
    campamentoId: string,
    categoriaId: string,
    datos: ActualizarCategoriaActividadCampamentoInputDto
  ): Promise<CategoriaActividadCampamentoDto> {
    return apiRequest<CategoriaActividadCampamentoDto>(
      `/campamentos/${campamentoId}/cronograma/categorias/${categoriaId}`,
      { method: "PATCH", body: datos }
    );
  },

  eliminarCategoriaCronograma(
    campamentoId: string,
    categoriaId: string
  ): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/cronograma/categorias/${categoriaId}`,
      { method: "DELETE" }
    );
  },

  listarActividadesCronograma(
    campamentoId: string,
    fecha?: string
  ): Promise<ActividadCronogramaCampamentoDto[]> {
    const qs = fecha ? `?fecha=${encodeURIComponent(fecha)}` : "";
    return apiRequest<ActividadCronogramaCampamentoDto[]>(
      `/campamentos/${campamentoId}/cronograma/actividades${qs}`
    );
  },

  crearActividadCronograma(
    campamentoId: string,
    datos: CrearActividadCronogramaCampamentoInputDto
  ): Promise<ActividadCronogramaCampamentoDto> {
    return apiRequest<ActividadCronogramaCampamentoDto>(
      `/campamentos/${campamentoId}/cronograma/actividades`,
      { method: "POST", body: datos }
    );
  },

  actualizarActividadCronograma(
    campamentoId: string,
    actividadId: string,
    datos: ActualizarActividadCronogramaCampamentoInputDto
  ): Promise<ActividadCronogramaCampamentoDto> {
    return apiRequest<ActividadCronogramaCampamentoDto>(
      `/campamentos/${campamentoId}/cronograma/actividades/${actividadId}`,
      { method: "PATCH", body: datos }
    );
  },

  eliminarActividadCronograma(
    campamentoId: string,
    actividadId: string
  ): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(
      `/campamentos/${campamentoId}/cronograma/actividades/${actividadId}`,
      { method: "DELETE" }
    );
  },

  actualizarConfigCronograma(
    campamentoId: string,
    datos: ActualizarConfigCronogramaInputDto
  ): Promise<CampamentoDto> {
    return apiRequest<CampamentoDto>(
      `/campamentos/${campamentoId}/cronograma/configuracion`,
      { method: "PATCH", body: datos }
    );
  },

  // --- Reportes ---
  reporteSeguro(campamentoId: string): Promise<ReporteSeguroDto> {
    return apiRequest<ReporteSeguroDto>(
      `/campamentos/${campamentoId}/reportes/seguro`
    );
  },

  reporteMedico(campamentoId: string): Promise<ReporteMedicoDto> {
    return apiRequest<ReporteMedicoDto>(
      `/campamentos/${campamentoId}/reportes/medico`
    );
  },

  reporteCocina(campamentoId: string): Promise<ReporteCocinaDto> {
    return apiRequest<ReporteCocinaDto>(
      `/campamentos/${campamentoId}/reportes/cocina`
    );
  },

  reporteFinanciero(campamentoId: string): Promise<ReporteFinancieroDto> {
    return apiRequest<ReporteFinancieroDto>(
      `/campamentos/${campamentoId}/reportes/financiero`
    );
  },

  reporteHabitaciones(campamentoId: string): Promise<ReporteHabitacionesDto> {
    return apiRequest<ReporteHabitacionesDto>(
      `/campamentos/${campamentoId}/reportes/habitaciones`
    );
  }
};
