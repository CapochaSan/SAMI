import { DomainError } from "../../errors/domain-errors";

export const TIPOS_PIN_MAPA_PREDIO = [
  "HABITACION",
  "COMEDOR",
  "SUM",
  "PILETA",
  "CANCHA",
  "BOTIQUIN",
  "BANOS",
  "PUNTO_ENCUENTRO",
  "DEPORTES",
  "ACTIVIDAD",
  "RESTRINGIDA",
  "PERSONALIZADO",
  "OTRO"
] as const;

export type TipoPinMapaPredio = (typeof TIPOS_PIN_MAPA_PREDIO)[number];

export const ICONOS_MAPA_PERMITIDOS = [
  // Alojamiento
  "BedDouble",
  "Home",
  "Tent",
  "Building2",
  "KeyRound",
  // Comida
  "Utensils",
  "Coffee",
  "Flame",
  "ChefHat",
  "Apple",
  // Deportes
  "Trophy",
  "Waves",
  "CircleDot",
  "Dumbbell",
  "Bike",
  // Seguridad
  "AlertTriangle",
  "ShieldAlert",
  "HeartPulse",
  "Flag",
  "Bell",
  // Servicios
  "Bath",
  "Droplets",
  "Zap",
  "Wifi",
  "Trash2",
  // Logística
  "Bus",
  "Car",
  "Package",
  "Music",
  "Camera",
  "MapPin",
  "Compass",
  "Trees"
] as const;

export type IconoMapaPermitido = (typeof ICONOS_MAPA_PERMITIDOS)[number];

export const TIPOS_ELEMENTO_SVG_MAPA = [
  // Edificios y techos
  "salon_sum",
  "pieza",
  "cabana",
  "pabellon",
  "edificio_planta",
  "banos_pieza",
  "bano_afuera",
  // Deporte y recreación
  "pileta",
  "cancha_futbol",
  "cancha_voley",
  "fogon",
  "gradas",
  // Naturaleza y terreno
  "pino",
  "bosque_pinos",
  "rio",
  "lago",
  "escalera",
  // Accesos
  "entrada",
  "estacionamiento"
] as const;

export type TipoElementoSvgMapa = (typeof TIPOS_ELEMENTO_SVG_MAPA)[number];

const COLOR_HEX_RE = /^#[0-9A-Fa-f]{6}$/;

export interface CoordenadasPinMapa {
  xPct: number;
  yPct: number;
}

export interface PinMapaExistenteRef {
  id: string;
  tipo: TipoPinMapaPredio;
  grupoId: string | null;
}

export function validarCoordenadasPinMapa(
  xPct: number,
  yPct: number
): CoordenadasPinMapa {
  if (
    typeof xPct !== "number" ||
    typeof yPct !== "number" ||
    !Number.isFinite(xPct) ||
    !Number.isFinite(yPct)
  ) {
    throw new DomainError(
      "COORDENADAS_PIN_INVALIDAS",
      "Las coordenadas del pin deben ser valores numéricos válidos."
    );
  }
  if (xPct < 0 || xPct > 100 || yPct < 0 || yPct > 100) {
    throw new DomainError(
      "COORDENADAS_PIN_INVALIDAS",
      "Las coordenadas del pin deben estar entre 0 y 100%."
    );
  }
  return {
    xPct: Math.round(xPct * 100) / 100,
    yPct: Math.round(yPct * 100) / 100
  };
}

export interface ValidarPinMapaParams {
  tipo: TipoPinMapaPredio;
  titulo: string;
  nota?: string | null;
  iconoPersonalizado?: string | null;
  colorHex?: string | null;
  xPct: number;
  yPct: number;
  grupoId?: string | null;
  grupoTipo?: string | null;
  pinesExistentes?: ReadonlyArray<PinMapaExistenteRef>;
  excluirPinId?: string;
}

export interface PinMapaNormalizado {
  tipo: TipoPinMapaPredio;
  titulo: string;
  nota: string | null;
  iconoPersonalizado: string | null;
  colorHex: string | null;
  xPct: number;
  yPct: number;
  grupoId: string | null;
}

export function validarPinMapaPredio(
  params: ValidarPinMapaParams
): PinMapaNormalizado {
  if (!TIPOS_PIN_MAPA_PREDIO.includes(params.tipo)) {
    throw new DomainError(
      "PIN_MAPA_INVALIDO",
      "El tipo de pin seleccionado no es válido."
    );
  }

  const titulo = (params.titulo ?? "").trim();
  if (!titulo || titulo.length > 100) {
    throw new DomainError(
      "PIN_MAPA_INVALIDO",
      "Ingresá un título de entre 1 y 100 caracteres para el pin."
    );
  }

  const notaLimpia =
    params.nota === undefined || params.nota === null
      ? null
      : params.nota.trim() || null;
  if (notaLimpia && notaLimpia.length > 255) {
    throw new DomainError(
      "PIN_MAPA_INVALIDO",
      "La nota del pin no puede superar los 255 caracteres."
    );
  }

  let iconoLimpio: string | null = null;
  if (params.iconoPersonalizado) {
    const rawIcon = params.iconoPersonalizado.trim();
    if (!ICONOS_MAPA_PERMITIDOS.includes(rawIcon as IconoMapaPermitido)) {
      throw new DomainError(
        "PIN_MAPA_INVALIDO",
        "El ícono seleccionado no forma parte del catálogo permitido."
      );
    }
    iconoLimpio = rawIcon;
  }

  let colorLimpio: string | null = null;
  if (params.colorHex) {
    const rawColor = params.colorHex.trim();
    if (!COLOR_HEX_RE.test(rawColor)) {
      throw new DomainError(
        "PIN_MAPA_INVALIDO",
        "El color debe tener formato hexadecimal válido (#RRGGBB)."
      );
    }
    colorLimpio = rawColor.toUpperCase();
  }

  const coords = validarCoordenadasPinMapa(params.xPct, params.yPct);

  let grupoId: string | null = null;
  if (params.tipo === "HABITACION") {
    const gid = params.grupoId?.trim() || "";
    if (!gid) {
      throw new DomainError(
        "PIN_HABITACION_SIN_GRUPO",
        "Los pines de tipo Habitación deben vincularse a una habitación existente."
      );
    }
    if (params.grupoTipo !== undefined && params.grupoTipo !== "HABITACION") {
      throw new DomainError(
        "PIN_HABITACION_TIPO_INVALIDO",
        "El grupo seleccionado no es una habitación del campamento."
      );
    }
    const duplicado = (params.pinesExistentes ?? []).some(
      (p) =>
        p.id !== params.excluirPinId &&
        p.grupoId !== null &&
        p.grupoId === gid
    );
    if (duplicado) {
      throw new DomainError(
        "HABITACION_YA_UBICADA_EN_MAPA",
        "Esta habitación ya tiene un pin ubicado en el mapa del predio."
      );
    }
    grupoId = gid;
  }

  return {
    tipo: params.tipo,
    titulo,
    nota: notaLimpia,
    iconoPersonalizado: iconoLimpio,
    colorHex: colorLimpio,
    xPct: coords.xPct,
    yPct: coords.yPct,
    grupoId
  };
}

const FECHA_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseIsoUtcMs(iso: string): number {
  if (!FECHA_ISO_RE.test(iso)) {
    throw new DomainError(
      "CAMPAMENTO_INVALIDO",
      "La fecha debe tener formato YYYY-MM-DD."
    );
  }
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y!, m! - 1, d!);
}

function formatUtcMsToIso(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Desplaza la fecha de una actividad clonada según `deltaDias = nuevo.fechaInicio - origen.fechaInicio`,
 * acotándola al rango `[fechaInicioNuevo, fechaFinNuevo]`.
 */
export function desplazarFechaActividadClonada(params: {
  fechaActividad: string;
  fechaInicioOrigen: string;
  fechaInicioNuevo: string;
  fechaFinNuevo: string;
}): string {
  const msActividad = parseIsoUtcMs(params.fechaActividad);
  const msInicioOrigen = parseIsoUtcMs(params.fechaInicioOrigen);
  const msInicioNuevo = parseIsoUtcMs(params.fechaInicioNuevo);
  const msFinNuevo = parseIsoUtcMs(params.fechaFinNuevo);

  const deltaMs = msInicioNuevo - msInicioOrigen;
  const desplazada = msActividad + deltaMs;
  const acotada = Math.max(msInicioNuevo, Math.min(msFinNuevo, desplazada));
  return formatUtcMsToIso(acotada);
}

export interface PinOrigenClonable {
  tipo: TipoPinMapaPredio;
  grupoId: string | null;
  titulo: string;
  nota: string | null;
  iconoPersonalizado?: string | null;
  colorHex?: string | null;
  xPct: number;
  yPct: number;
}

export interface PinDestinoClonado {
  tipo: TipoPinMapaPredio;
  grupoId: string | null;
  titulo: string;
  nota: string | null;
  iconoPersonalizado: string | null;
  colorHex: string | null;
  xPct: number;
  yPct: number;
}

/**
 * Calcula qué pines se deben clonar al nuevo campamento y cómo remapear `grupoId`.
 * Si `clonarGrupos` es false, clona únicamente pines operativos (`grupoId = null`).
 */
export function construirPlanClonadoPines(params: {
  pinesOrigen: ReadonlyArray<PinOrigenClonable>;
  grupoIdMap: ReadonlyMap<string, string>;
  clonarGrupos: boolean;
}): PinDestinoClonado[] {
  const resultado: PinDestinoClonado[] = [];
  for (const pin of params.pinesOrigen) {
    if (pin.tipo === "HABITACION") {
      if (!params.clonarGrupos || !pin.grupoId) {
        continue;
      }
      const nuevoGrupoId = params.grupoIdMap.get(pin.grupoId);
      if (!nuevoGrupoId) {
        continue;
      }
      resultado.push({
        tipo: "HABITACION",
        grupoId: nuevoGrupoId,
        titulo: pin.titulo,
        nota: pin.nota,
        iconoPersonalizado: pin.iconoPersonalizado ?? null,
        colorHex: pin.colorHex ?? null,
        xPct: pin.xPct,
        yPct: pin.yPct
      });
    } else {
      resultado.push({
        tipo: pin.tipo,
        grupoId: null,
        titulo: pin.titulo,
        nota: pin.nota,
        iconoPersonalizado: pin.iconoPersonalizado ?? null,
        colorHex: pin.colorHex ?? null,
        xPct: pin.xPct,
        yPct: pin.yPct
      });
    }
  }
  return resultado;
}
