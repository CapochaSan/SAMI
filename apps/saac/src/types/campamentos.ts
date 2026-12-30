export {
  ECOSISTEMA_BASE_VERSION,
  ECOSISTEMA_CODENAME,
  ECOSISTEMA_VERSION,
  formatWhatsAppUrl,
  ICONOS_PIN_MAPA_PERMITIDOS,
  normalizarHitosDiaCronograma,
  RolSistema,
  SAAC_VERSION_LABEL,
  sanitizePhone,
  TIPOS_ELEMENTO_MAPA_SVG
} from "@sami/contracts";

export type {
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
  CampamentoAsignadoResumenDto,
  CampamentoDto,
  CategoriaActividadCampamentoDto,
  ClonarCampamentoResultadoDto,
  ClonarEstructuraCampamentoInputDto,
  ConflictoTramoVehiculoErrorDto,
  ConflictoTramoVehiculoItemDto,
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
  EquipoCampamentoDto,
  EstadoCampamentoDto,
  EstadoCuentaInscripcionDto,
  EstadoVinculacionDto,
  GrupoCampamentoDto,
  HitoCronogramaItemDto,
  HitosDiaCronogramaDto,
  IconoPinMapaDto,
  ImportarInscripcionesLoteInputDto,
  InvitacionExternaCampamentoDto,
  InvitacionExternaPublicaDto,
  MapaConfigDto,
  MapElementDto,
  MapaPredioHabitacionIntegranteDto,
  MapaPredioHabitacionResumenDto,
  MapaPredioPinDto,
  MapaPredioResponseDto,
  ModoMapaPredioDto,
  MovimientoCajaCampamentoDto,
  OpcionesClonadoCampamentoDto,
  PagoCampamentoDto,
  PaseListaVehiculoInputDto,
  PersonaDisponibleCampamentoDto,
  PlanCuotasCampamentoDto,
  ReporteCocinaDto,
  ReporteFinancieroDto,
  ReporteHabitacionesDto,
  ReporteMedicoDto,
  ReporteSeguroDto,
  ResumenClonadoCampamentoDto,
  ResumenFinancieroCampamentoDto,
  RolEquipoCampamentoDto,
  RolParticipanteCampamentoDto,
  TarifaDiferenciadaCampamentoDto,
  TipoElementoMapaSvgDto,
  TipoGrupoCampamentoDto,
  TipoMovimientoCajaCampamentoDto,
  TipoPinMapaPredioDto,
  TipoVehiculoCampamentoDto,
  TramoVehiculoCampamentoDto,
  UsuarioPerfilDto,
  VehiculoCampamentoDto,
  VehiculoConAvisosDto
} from "@sami/contracts";

import type {
  CampamentoDto,
  EstadoCampamentoDto,
  GrupoCampamentoDto,
  RolEquipoCampamentoDto,
  RolParticipanteCampamentoDto,
  VehiculoCampamentoDto
} from "@sami/contracts";

export type AppSection =
  | "dashboard"
  | "campers"
  | "finance"
  | "health"
  | "subgroups"
  | "mapa"
  | "transport"
  | "schedule"
  | "reports"
  | "team"
  | "camp_settings"
  | "settings";

export type CampamentoListItem = CampamentoDto & {
  rolCampamento: RolEquipoCampamentoDto;
};

export interface InscripcionDetalle {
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
  rol: RolParticipanteCampamentoDto;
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

export interface EquipoCampamentoDetalle {
  id: string;
  campamentoId: string;
  usuarioId: string;
  rolCampamento: RolEquipoCampamentoDto;
  activo: boolean;
  email: string;
  estadoVinculacion: string;
}

export type GrupoConIntegrantes = GrupoCampamentoDto & {
  integrantesIds: string[];
  capitanesIds?: string[];
};

export type VehiculoConPasajeros = VehiculoCampamentoDto & {
  pasajeros: Array<{
    inscripcionId: string;
    viajaIda: boolean;
    viajaVuelta: boolean;
    presenteIda: boolean;
    presenteVuelta: boolean;
  }>;
};

export interface ImportarLoteResultado {
  creadas: number;
  yaInscriptas: number;
  errores: string[];
}

export const ESTADO_CAMPAMENTO_LABELS: Record<EstadoCampamentoDto, string> = {
  BORRADOR: "Borrador",
  ACTIVO: "Activo",
  FINALIZADO: "Finalizado",
  ARCHIVADO: "Archivado"
};

export const ROL_EQUIPO_LABELS: Record<RolEquipoCampamentoDto, string> = {
  ADMIN_CAMPAMENTO: "Administrador",
  TESORERO: "Tesorero",
  PROFE: "Profe / Líder",
  COCINA: "Cocina",
  LOGISTICA: "Logística",
  MEDICO: "Salud / Médico",
  PIEZAS: "Habitaciones",
  SOLO_LECTURA: "Solo lectura"
};

export const ROL_PARTICIPANTE_LABELS: Record<RolParticipanteCampamentoDto, string> = {
  ACAMPANTE: "Acampante",
  PROFE: "Profe",
  COCINA: "Cocina",
  ORGANIZADOR: "Organizador",
  INVITADO: "Invitado"
};

export interface EmergenciaContacto {
  nombre: string;
  rol?: string;
  telefono?: string | null;
}

export interface EmergenciaHospital {
  nombre: string;
  direccion?: string;
  telefono?: string | null;
  coordenadas?: string | null;
  notas?: string;
}

export interface EmergenciaInfo {
  hospitalCercano?: string | null;
  direccionPredio?: string | null;
  coordenadas?: string | null;
  contactos?: EmergenciaContacto[];
  hospitales?: EmergenciaHospital[];
  notas?: string | null;
}
