import { normalizeSearch } from "@/lib/format";
import type {
  GrupoConIntegrantes,
  InscripcionDetalle,
  RolParticipanteCampamentoDto,
  TramoVehiculoCampamentoDto,
  VehiculoConPasajeros
} from "@/types/campamentos";

export interface VehiculoRef {
  id: string;
  nombre: string;
}

export interface AsignacionVehiculoResumen {
  ida: VehiculoRef | null;
  vuelta: VehiculoRef | null;
}

export interface ConflictoLocalTramo {
  inscripcionId: string;
  tramo: "IDA" | "VUELTA";
  vehiculoActualId: string;
  vehiculoActualNombre: string;
}

export type FiltroEstadoAsignacion =
  | "ALL"
  | "ASIGNADOS"
  | "SIN_ASIGNAR"
  | "SIN_IDA"
  | "SIN_VUELTA"
  | "OTRO_VEHICULO";

export interface FiltrosTransporteAsignacion {
  query: string;
  estado: FiltroEstadoAsignacion;
  rol: RolParticipanteCampamentoDto | "ALL";
  sexo: "ALL" | "M" | "F";
  edadMin: string;
  edadMax: string;
  equipoId: string;
}

export function buildAsignacionesPorInscripcion(
  vehiculos: VehiculoConPasajeros[]
): Map<string, AsignacionVehiculoResumen> {
  const map = new Map<string, AsignacionVehiculoResumen>();
  for (const v of vehiculos) {
    const ref: VehiculoRef = { id: v.id, nombre: v.nombre };
    for (const p of v.pasajeros) {
      const prev = map.get(p.inscripcionId) ?? { ida: null, vuelta: null };
      if (p.viajaIda) prev.ida = ref;
      if (p.viajaVuelta) prev.vuelta = ref;
      map.set(p.inscripcionId, prev);
    }
  }
  return map;
}

export function detectarConflictosEnTramo(
  asignaciones: Map<string, AsignacionVehiculoResumen>,
  vehiculoDestinoId: string,
  inscripcionId: string,
  tramo: TramoVehiculoCampamentoDto
): ConflictoLocalTramo[] {
  const asig = asignaciones.get(inscripcionId);
  if (!asig) return [];
  const conflictos: ConflictoLocalTramo[] = [];
  if (
    (tramo === "IDA" || tramo === "AMBOS") &&
    asig.ida &&
    asig.ida.id !== vehiculoDestinoId
  ) {
    conflictos.push({
      inscripcionId,
      tramo: "IDA",
      vehiculoActualId: asig.ida.id,
      vehiculoActualNombre: asig.ida.nombre
    });
  }
  if (
    (tramo === "VUELTA" || tramo === "AMBOS") &&
    asig.vuelta &&
    asig.vuelta.id !== vehiculoDestinoId
  ) {
    conflictos.push({
      inscripcionId,
      tramo: "VUELTA",
      vehiculoActualId: asig.vuelta.id,
      vehiculoActualNombre: asig.vuelta.nombre
    });
  }
  return conflictos;
}

export function estaEnVehiculoParaTramo(
  entry: VehiculoConPasajeros["pasajeros"][number] | undefined,
  tramo: TramoVehiculoCampamentoDto
): boolean {
  if (!entry) return false;
  if (tramo === "IDA") return entry.viajaIda;
  if (tramo === "VUELTA") return entry.viajaVuelta;
  return entry.viajaIda && entry.viajaVuelta;
}

export function buildMiembrosPorGrupoMap(
  grupos: GrupoConIntegrantes[]
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const g of grupos) {
    map.set(g.id, new Set(g.integrantesIds ?? []));
  }
  return map;
}

export function calcularEdadDesdeFecha(
  fechaNacimiento?: string | null,
  referencia: Date = new Date()
): number | null {
  if (!fechaNacimiento) return null;
  const parsed = new Date(
    fechaNacimiento.includes("T") ? fechaNacimiento : `${fechaNacimiento}T00:00:00`
  );
  if (Number.isNaN(parsed.getTime())) return null;
  let age = referencia.getFullYear() - parsed.getFullYear();
  const m = referencia.getMonth() - parsed.getMonth();
  if (m < 0 || (m === 0 && referencia.getDate() < parsed.getDate())) {
    age -= 1;
  }
  return age >= 0 && age < 130 ? age : null;
}

export function filterParticipantesTransporte(params: {
  inscripciones: InscripcionDetalle[];
  vehiculoActivoId: string;
  activeVehPassMap: Map<string, VehiculoConPasajeros["pasajeros"][number]>;
  asignaciones: Map<string, AsignacionVehiculoResumen>;
  miembrosPorGrupo: Map<string, Set<string>>;
  filtros: FiltrosTransporteAsignacion;
}): InscripcionDetalle[] {
  const {
    inscripciones,
    vehiculoActivoId,
    activeVehPassMap,
    asignaciones,
    miembrosPorGrupo,
    filtros
  } = params;
  const q = normalizeSearch(filtros.query);
  const minVal = filtros.edadMin.trim() ? Number(filtros.edadMin) : null;
  const maxVal = filtros.edadMax.trim() ? Number(filtros.edadMax) : null;
  const equipoSet = filtros.equipoId
    ? miembrosPorGrupo.get(filtros.equipoId)
    : undefined;

  return inscripciones
    .filter((i) => i.asiste)
    .filter((i) => {
      const asig = asignaciones.get(i.id);
      const inThis = activeVehPassMap.has(i.id);

      if (filtros.estado === "ASIGNADOS" && !inThis) return false;
      if (filtros.estado === "SIN_ASIGNAR" && (asig?.ida || asig?.vuelta)) {
        return false;
      }
      if (filtros.estado === "SIN_IDA" && asig?.ida) return false;
      if (filtros.estado === "SIN_VUELTA" && asig?.vuelta) return false;
      if (filtros.estado === "OTRO_VEHICULO") {
        const enOtro =
          (asig?.ida && asig.ida.id !== vehiculoActivoId) ||
          (asig?.vuelta && asig.vuelta.id !== vehiculoActivoId);
        if (!enOtro) return false;
      }

      if (filtros.rol !== "ALL" && i.rol !== filtros.rol) return false;

      if (filtros.sexo !== "ALL") {
        const sx = (i.sexo ?? "").toUpperCase();
        if (filtros.sexo === "M" && sx !== "M" && sx !== "MASCULINO") return false;
        if (filtros.sexo === "F" && sx !== "F" && sx !== "FEMENINO") return false;
      }

      if (minVal !== null || maxVal !== null) {
        const edad = calcularEdadDesdeFecha(i.fechaNacimiento);
        if (edad === null) return false;
        if (minVal !== null && Number.isFinite(minVal) && edad < minVal) {
          return false;
        }
        if (maxVal !== null && Number.isFinite(maxVal) && edad > maxVal) {
          return false;
        }
      }

      if (filtros.equipoId && (!equipoSet || !equipoSet.has(i.id))) {
        return false;
      }

      if (!q) return true;
      return normalizeSearch(
        `${i.apellido} ${i.nombre} ${i.dni ?? ""}`
      ).includes(q);
    })
    .sort((a, b) =>
      `${a.apellido} ${a.nombre}`.localeCompare(`${b.apellido} ${b.nombre}`)
    );
}
