import {
  ActividadCronogramaCampamentoDto,
  ActualizarActividadCronogramaCampamentoInputDto,
  ActualizarCampamentoInputDto,
  ActualizarCategoriaActividadCampamentoInputDto,
  ActualizarConfigCronogramaInputDto,
  ActualizarEmergenciaCampamentoInputDto,
  ActualizarGrupoCampamentoInputDto,
  ActualizarHabitacionInscripcionInputDto,
  ActualizarIdentidadInscripcionInputDto,
  ActualizarInscripcionCampamentoInputDto,
  ActualizarPlanCuotasCampamentoInputDto,
  ActualizarSaludInscripcionInputDto,
  ActualizarTarifaDiferenciadaInputDto,
  ActualizarTarifaInscripcionInputDto,
  ActualizarVehiculoCampamentoInputDto,
  AsignarGrupoCampamentoInputDto,
  AsignarPasajeroVehiculoInputDto,
  CampamentoDto,
  CategoriaActividadCampamentoDto,
  CrearActividadCronogramaCampamentoInputDto,
  CrearCategoriaActividadCampamentoInputDto,
  CrearGrupoCampamentoInputDto,
  CrearInscripcionFlexibleInputDto,
  CrearMovimientoCajaExtendidoInputDto,
  CrearPagoCampamentoInputDto,
  CrearPinMapaInputDto,
  CrearPlanCuotasCampamentoInputDto,
  CrearTarifaDiferenciadaInputDto,
  CrearVehiculoCampamentoInputDto,
  EquipoCampamentoDto,
  EstadoCampamentoDto,
  GrupoCampamentoDto,
  InvitacionExternaCampamentoDto,
  InvitacionExternaPublicaDto,
  MapaConfigDto,
  MapElementDto,
  MapaPredioPinDto,
  ModoMapaPredioDto,
  MovimientoCajaCampamentoDto,
  PagoCampamentoDto,
  PaseListaVehiculoInputDto,
  PersonaDisponibleCampamentoDto,
  PlanCuotasCampamentoDto,
  ReporteCocinaDto,
  ReporteHabitacionesDto,
  ReporteMedicoDto,
  ReporteSeguroDto,
  RolEquipoCampamentoDto,
  TarifaDiferenciadaCampamentoDto,
  TipoPinMapaPredioDto,
  VehiculoCampamentoDto
} from "@sami/contracts";
import { Campamento } from "@sami/domain";

export interface ICampamentosAuditoriaPort {
  registrar(input: {
    usuarioId?: string | null;
    modulo: "CAMPAMENTOS";
    accion: string;
    entidad: string;
    entidadId?: string | null;
    resumen: string;
    snapshotAntes?: Record<string, unknown> | null;
    snapshotDespues?: Record<string, unknown> | null;
    metadata?: Record<string, unknown> | null;
  }): Promise<void>;
}

export interface ICampamentosAgendaSyncPort {
  sincronizarActividadEspecial(params: {
    iglesiaId: string;
    campamento: Campamento;
    actorUsuarioId: string;
  }): Promise<string>;
  desvincularOCancelar(params: {
    reunionAgendaId: string;
    cancelar: boolean;
  }): Promise<void>;
}

export interface InscripcionDetallePersistida {
  id: string;
  campamentoId: string;
  personaId: string;
  nombre: string;
  apellido: string;
  dni: string | null;
  fechaNacimiento: string | null;
  sexo: string | null;
  telefono: string | null;
  domicilio: string | null;
  tutorNombre: string | null;
  telefonoEmergencia: string | null;
  rol: "ACAMPANTE" | "PROFE" | "COCINA" | "ORGANIZADOR" | "INVITADO";
  estadoInscripcion: string;
  asiste: boolean;
  planCuotasId: string | null;
  tarifaDiferenciadaId?: string | null;
  tarifaDiferenciadaNombre?: string | null;
  tarifaDiferenciadaMonto?: string | null;
  costoPersonalizado: string | null;
  motivoCostoPersonalizado?: string | null;
  habitacion: string | null;
  restriccionesAlimentarias: string | null;
  menuEspecial: string | null;
  alergias: string | null;
  medicacion: string | null;
  obraSocial: string | null;
  grupoSanguineo: string | null;
  observacionesMedicas: string | null;
  contactoEmergenciaNombre: string | null;
  contactoEmergenciaTelefono: string | null;
  legacySaacId: number | null;
}

export interface PagoPersistido {
  id: string;
  campamentoId: string;
  inscripcionId: string;
  monto: string;
  fecha: string;
  medioPago: string | null;
  concepto: string | null;
  cuotaNumero: number | null;
  comprobante: string | null;
  registradoPorUsuarioId: string;
  legacySaacId: number | null;
}

export interface MovimientoPersistido {
  id: string;
  campamentoId: string;
  inscripcionId: string | null;
  tipo: "VENTA" | "OFRENDA" | "EGRESO" | "AJUSTE";
  categoria: string | null;
  descripcion: string;
  monto: string;
  fecha: string;
  medioPago: string | null;
  registradoPorUsuarioId: string;
  legacyTabla: string | null;
  legacySaacId: number | null;
}

export interface CampamentosEquipoItemDetalle extends EquipoCampamentoDto {
  email: string;
  estadoVinculacion: string;
}

export interface InvitacionExternaPersistida {
  id: string;
  campamentoId: string;
  campamentoNombre: string;
  email: string;
  rolCampamento: RolEquipoCampamentoDto;
  token: string;
  expiraEn: Date;
  usadaEn: Date | null;
  revocada: boolean;
  creadaPorUsuarioId: string;
}

/**
 * Puerto unificado de persistencia para el Bounded Context `campamentos`.
 * Por invariante RN-06, NO expone ninguna tabla confidencial ni notas pastorales.
 */
export interface ICampamentoMapaStoragePort {
  subirImagenMapa(params: {
    campamentoId: string;
    buffer: Uint8Array;
    contentType: string;
    extension: string;
  }): Promise<{ url: string; path: string }>;
  eliminarImagenMapa(path: string | null | undefined): Promise<void>;
  copiarImagenMapa(params: {
    origenPath: string;
    destinoCampamentoId: string;
  }): Promise<{ url: string; path: string } | null>;
}

export interface MapaPredioPersistido {
  mapaModo: ModoMapaPredioDto;
  mapaPredioUrl: string | null;
  mapaPredioPath: string | null;
  mapaPredioActualizadoEn: string | null;
  mapaElementos: MapElementDto[];
  mapaConfig: MapaConfigDto | null;
  pines: MapaPredioPinDto[];
}

export interface PinMapaPersistidoInput {
  tipo: TipoPinMapaPredioDto;
  grupoId: string | null;
  titulo: string;
  nota: string | null;
  iconoPersonalizado: string | null;
  colorHex: string | null;
  xPct: number;
  yPct: number;
}

export interface ICampamentosStorePort {
  // Campamentos
  listarCampamentosParaUsuario(params: {
    usuarioId: string;
    iglesiaId: string | null;
    accesoTotal: boolean;
  }): Promise<Array<CampamentoDto & { rolCampamento: string }>>;
  obtenerCampamentoDominio(campamentoId: string): Promise<Campamento | null>;
  obtenerCampamentoDto(campamentoId: string): Promise<CampamentoDto | null>;
  crearCampamento(
    campamento: Campamento,
    categoriasIniciales: ReadonlyArray<{
      nombre: string;
      color: string;
      icono: string;
      orden: number;
    }>
  ): Promise<CampamentoDto>;
  actualizarCampamento(campamento: Campamento): Promise<CampamentoDto>;
  eliminarCampamento(campamentoId: string): Promise<void>;

  // Equipo e invitaciones externas
  listarEquipo(campamentoId: string): Promise<CampamentosEquipoItemDetalle[]>;
  asignarMiembroEquipo(params: {
    campamentoId: string;
    usuarioId: string;
    rolCampamento: RolEquipoCampamentoDto;
    activo: boolean;
  }): Promise<CampamentosEquipoItemDetalle>;
  actualizarMiembroEquipo(params: {
    campamentoId: string;
    usuarioId: string;
    rolCampamento?: RolEquipoCampamentoDto;
    activo?: boolean;
  }): Promise<CampamentosEquipoItemDetalle>;
  quitarMiembroEquipo(campamentoId: string, usuarioId: string): Promise<void>;
  contarAdminsCampamento(campamentoId: string): Promise<number>;

  crearInvitacionExterna(params: {
    campamentoId: string;
    email: string;
    rolCampamento: RolEquipoCampamentoDto;
    token: string;
    expiraEn: Date;
    creadaPorUsuarioId: string;
  }): Promise<InvitacionExternaCampamentoDto>;
  listarInvitacionesExternas(
    campamentoId: string
  ): Promise<InvitacionExternaCampamentoDto[]>;
  revocarInvitacionExterna(
    campamentoId: string,
    invitacionId: string
  ): Promise<void>;
  obtenerInvitacionPorToken(
    token: string
  ): Promise<InvitacionExternaPersistida | null>;
  aceptarInvitacionYRegistrarStaff(params: {
    invitacionId: string;
    campamentoId: string;
    rolCampamento: RolEquipoCampamentoDto;
    email: string;
    passwordHash?: string;
    iglesiaId: string;
    usuarioExistenteId?: string | null;
  }): Promise<{
    usuarioId: string;
    email: string;
    rol: string;
    personaId: string | null;
    iglesiaId: string | null;
    estadoVinculacion: string;
    esSuperAdmin: boolean;
  }>;

  // Personas disponibles & inscripciones
  buscarPersonasDisponibles(params: {
    campamentoId: string;
    q?: string;
  }): Promise<PersonaDisponibleCampamentoDto[]>;
  listarInscripcionesDetalle(
    campamentoId: string
  ): Promise<InscripcionDetallePersistida[]>;
  obtenerInscripcionDetalle(
    campamentoId: string,
    inscripcionId: string
  ): Promise<InscripcionDetallePersistida | null>;
  existeInscripcion(campamentoId: string, personaId: string): Promise<boolean>;
  crearInscripcionYPersonaOpcional(params: {
    campamentoId: string;
    datos: CrearInscripcionFlexibleInputDto;
    actorUsuarioId: string;
  }): Promise<InscripcionDetallePersistida>;
  actualizarInscripcion(params: {
    campamentoId: string;
    inscripcionId: string;
    datos: ActualizarInscripcionCampamentoInputDto;
  }): Promise<InscripcionDetallePersistida>;
  actualizarIdentidadPersonaDesdeInscripcion(params: {
    campamentoId: string;
    inscripcionId: string;
    datos: ActualizarIdentidadInscripcionInputDto;
  }): Promise<{
    actualizada: InscripcionDetallePersistida;
    antes: Record<string, unknown>;
    despues: Record<string, unknown>;
  }>;
  actualizarSaludInscripcion(params: {
    campamentoId: string;
    inscripcionId: string;
    datos: ActualizarSaludInscripcionInputDto;
  }): Promise<InscripcionDetallePersistida>;
  actualizarHabitacionInscripcion(params: {
    campamentoId: string;
    inscripcionId: string;
    datos: ActualizarHabitacionInscripcionInputDto;
  }): Promise<InscripcionDetallePersistida>;
  buscarPersonaMatchImportacion(params: {
    dni: string | null;
    nombre: string;
    apellido: string;
    fechaNacimiento: string | null;
  }): Promise<string | null>;

  // Finanzas
  listarPagos(campamentoId: string): Promise<PagoPersistido[]>;
  obtenerPago(campamentoId: string, pagoId: string): Promise<PagoPersistido | null>;
  crearPago(params: {
    campamentoId: string;
    datos: CrearPagoCampamentoInputDto;
    registradoPorUsuarioId: string;
  }): Promise<PagoCampamentoDto>;
  eliminarPago(campamentoId: string, pagoId: string): Promise<void>;

  listarMovimientos(campamentoId: string): Promise<MovimientoPersistido[]>;
  obtenerMovimiento(
    campamentoId: string,
    movimientoId: string
  ): Promise<MovimientoPersistido | null>;
  crearMovimiento(params: {
    campamentoId: string;
    datos: CrearMovimientoCajaExtendidoInputDto;
    registradoPorUsuarioId: string;
  }): Promise<MovimientoCajaCampamentoDto>;
  eliminarMovimiento(campamentoId: string, movimientoId: string): Promise<void>;

  listarPlanesCuotas(campamentoId: string): Promise<PlanCuotasCampamentoDto[]>;
  crearPlanCuotas(
    campamentoId: string,
    datos: CrearPlanCuotasCampamentoInputDto
  ): Promise<PlanCuotasCampamentoDto>;
  actualizarPlanCuotas(
    campamentoId: string,
    planId: string,
    datos: ActualizarPlanCuotasCampamentoInputDto
  ): Promise<PlanCuotasCampamentoDto>;
  eliminarPlanCuotas(campamentoId: string, planId: string): Promise<void>;
  asignarPlanCuotasAInscripciones(params: {
    campamentoId: string;
    inscripcionIds: string[];
    planCuotasId: string | null;
  }): Promise<{ actualizadas: number }>;

  listarTarifasDiferenciadas(
    campamentoId: string
  ): Promise<TarifaDiferenciadaCampamentoDto[]>;
  crearTarifaDiferenciada(
    campamentoId: string,
    datos: CrearTarifaDiferenciadaInputDto
  ): Promise<TarifaDiferenciadaCampamentoDto>;
  actualizarTarifaDiferenciada(
    campamentoId: string,
    tarifaId: string,
    datos: ActualizarTarifaDiferenciadaInputDto
  ): Promise<TarifaDiferenciadaCampamentoDto>;
  eliminarTarifaDiferenciada(
    campamentoId: string,
    tarifaId: string
  ): Promise<void>;
  actualizarTarifaInscripcion(params: {
    campamentoId: string;
    inscripcionId: string;
    datos: ActualizarTarifaInscripcionInputDto;
  }): Promise<InscripcionDetallePersistida>;
  asignarTarifaMasiva(params: {
    campamentoId: string;
    inscripcionIds: string[];
    tarifaDiferenciadaId: string | null;
  }): Promise<{ actualizadas: number }>;

  // Grupos y transporte
  listarGrupos(
    campamentoId: string
  ): Promise<
    Array<GrupoCampamentoDto & { integrantesIds: string[]; capitanesIds?: string[] }>
  >;
  crearGrupo(
    campamentoId: string,
    datos: CrearGrupoCampamentoInputDto
  ): Promise<GrupoCampamentoDto>;
  actualizarGrupo(
    campamentoId: string,
    grupoId: string,
    datos: ActualizarGrupoCampamentoInputDto
  ): Promise<GrupoCampamentoDto>;
  eliminarGrupo(campamentoId: string, grupoId: string): Promise<void>;
  asignarInscripcionAGrupo(
    campamentoId: string,
    datos: AsignarGrupoCampamentoInputDto
  ): Promise<void>;
  quitarInscripcionDeGrupo(
    campamentoId: string,
    grupoId: string,
    inscripcionId: string
  ): Promise<void>;

  listarVehiculos(campamentoId: string): Promise<
    Array<
      VehiculoCampamentoDto & {
        pasajeros: Array<{
          inscripcionId: string;
          viajaIda: boolean;
          viajaVuelta: boolean;
          presenteIda: boolean;
          presenteVuelta: boolean;
        }>;
      }
    >
  >;
  obtenerVehiculo(
    campamentoId: string,
    vehiculoId: string
  ): Promise<(VehiculoCampamentoDto & { ocupadosIda: number; ocupadosVuelta: number }) | null>;
  crearVehiculo(
    campamentoId: string,
    datos: CrearVehiculoCampamentoInputDto
  ): Promise<VehiculoCampamentoDto>;
  actualizarVehiculo(
    campamentoId: string,
    vehiculoId: string,
    datos: ActualizarVehiculoCampamentoInputDto
  ): Promise<VehiculoCampamentoDto>;
  eliminarVehiculo(campamentoId: string, vehiculoId: string): Promise<void>;
  asignarPasajeroVehiculo(
    campamentoId: string,
    datos: AsignarPasajeroVehiculoInputDto & {
      viajaIda: boolean;
      viajaVuelta: boolean;
    }
  ): Promise<void>;
  quitarPasajeroVehiculo(
    campamentoId: string,
    vehiculoId: string,
    inscripcionId: string,
    tramo?: "IDA" | "VUELTA" | "AMBOS"
  ): Promise<void>;
  actualizarPaseLista(
    campamentoId: string,
    vehiculoId: string,
    datos: PaseListaVehiculoInputDto
  ): Promise<void>;

  // Cronograma
  listarCategoriasCronograma(
    campamentoId: string
  ): Promise<CategoriaActividadCampamentoDto[]>;
  crearCategoriaCronograma(
    campamentoId: string,
    datos: CrearCategoriaActividadCampamentoInputDto
  ): Promise<CategoriaActividadCampamentoDto>;
  actualizarCategoriaCronograma(
    campamentoId: string,
    categoriaId: string,
    datos: ActualizarCategoriaActividadCampamentoInputDto
  ): Promise<CategoriaActividadCampamentoDto>;
  eliminarCategoriaCronograma(
    campamentoId: string,
    categoriaId: string
  ): Promise<void>;

  listarActividadesCronograma(
    campamentoId: string,
    fecha?: string
  ): Promise<ActividadCronogramaCampamentoDto[]>;
  crearActividadCronograma(
    campamentoId: string,
    datos: CrearActividadCronogramaCampamentoInputDto
  ): Promise<ActividadCronogramaCampamentoDto>;
  actualizarActividadCronograma(
    campamentoId: string,
    actividadId: string,
    datos: ActualizarActividadCronogramaCampamentoInputDto
  ): Promise<ActividadCronogramaCampamentoDto>;
  eliminarActividadCronograma(
    campamentoId: string,
    actividadId: string
  ): Promise<void>;
  actualizarConfigCronograma(
    campamentoId: string,
    datos: ActualizarConfigCronogramaInputDto
  ): Promise<CampamentoDto>;

  // Mapa interactivo del predio y clonado de estructura (v2.6.0 — Pasada A)
  obtenerMapaPredio(campamentoId: string): Promise<MapaPredioPersistido>;
  actualizarMapaImagen(
    campamentoId: string,
    params: {
      mapaPredioUrl: string | null;
      mapaPredioPath: string | null;
      mapaPredioActualizadoEn: Date | null;
      limpiarPines?: boolean;
    }
  ): Promise<void>;
  actualizarMapaLienzo(
    campamentoId: string,
    params: {
      mapaModo?: ModoMapaPredioDto;
      mapaElementos?: MapElementDto[];
      mapaConfig?: MapaConfigDto | null;
    }
  ): Promise<void>;
  crearPinMapa(
    campamentoId: string,
    datos: PinMapaPersistidoInput
  ): Promise<MapaPredioPinDto>;
  actualizarPinMapa(
    campamentoId: string,
    pinId: string,
    datos: PinMapaPersistidoInput
  ): Promise<MapaPredioPinDto>;
  eliminarPinMapa(campamentoId: string, pinId: string): Promise<void>;
  marcarClonadoDesde(
    campamentoId: string,
    origenCampamentoId: string
  ): Promise<void>;

  // Helpers internos
  buscarUsuarioPorEmail(
    email: string
  ): Promise<{ id: string; email: string } | null>;
}

export type CrearPinMapaPayload = CrearPinMapaInputDto;

export interface ICampamentosBackendUnitOfWork {
  ejecutarEnTransaccion<T>(
    work: (ctx: {
      store: ICampamentosStorePort;
      agendaSync: ICampamentosAgendaSyncPort;
    }) => Promise<T>
  ): Promise<T>;
}

export type CampamentosReportesBundle = {
  seguro: ReporteSeguroDto;
  medico: ReporteMedicoDto;
  cocina: ReporteCocinaDto;
  habitaciones: ReporteHabitacionesDto;
};

export type ActualizarCampamentoPatch = ActualizarCampamentoInputDto & {
  estado?: EstadoCampamentoDto;
};

export type InvitacionPublicaView = InvitacionExternaPublicaDto;
