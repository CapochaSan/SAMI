// Utilidades puras compartidas de Cancionero para clientes (apps/web)
// Cero dependencias externas: compatible con browser, Next.js y Node.
import type {
  FormatoAcordesDto,
  ImportarCancionItemDto
} from "../schemas/cancionero.schemas";

export type FormatoOrigenImportCancion = "HOLYRICS" | "SAMI_UNIFICADO";

export interface CancionImportItem extends ImportarCancionItemDto {
  origenExternoId: string | null;
  tituloNormalizado: string;
  artista: string | null;
  autor: string | null;
  tonalidadBase: string | null;
  bpm: number | null;
  compas: string | null;
  letraLimpia: string;
  letraConAcordes: string | null;
  formatoAcordes: FormatoAcordesDto;
  urlYoutube: string | null;
  urlSpotify: string | null;
  notas: string | null;
  etiquetas: string[];
  esHimnoNumerado: boolean;
}

export interface CancionImportParseOptions {
  etiquetarHimnosNumerados?: boolean;
}

export interface CancionImportAdvertencia {
  indice: number;
  titulo: string | null;
  motivo: string;
}

export interface CancionImportParseResult {
  formato: FormatoOrigenImportCancion;
  canciones: CancionImportItem[];
  omitidasPorValidacion: number;
  himnosDetectados: number;
  conAcordes: number;
  advertencias: CancionImportAdvertencia[];
}

export interface ICancionImportStrategy {
  readonly formato: FormatoOrigenImportCancion;
  puedeParsear(raw: unknown): boolean;
  parsear(
    raw: unknown,
    opciones?: CancionImportParseOptions
  ): CancionImportParseResult;
}

const REGEX_HIMNO_NUMERADO = /^\d{1,4}[\s.\-\u2013]+/;
const REGEX_CHORDPRO_TAG =
  /\[[A-G](?:#|b)?(?:maj|min|m|M|dim|aug|sus|add|º|ø|°)?\d*(?:(?:[#b](?:5|9|11|13))|add\d+|sus\d*)*?(?:\/[A-G](?:#|b)?)?\]/;

export function sanitizarTextoCancion(valor: unknown): string {
  if (typeof valor !== "string") return "";
  return valor
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00A0/g, " ")
    .trim();
}

export function sanitizarTextoOpcional(valor: unknown): string | null {
  const limpio = sanitizarTextoCancion(valor);
  return limpio.length > 0 ? limpio : null;
}

export function sanitizarMultilineaOpcional(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00A0/g, " ")
    .replace(/[ \t]+$/gm, "")
    .replace(/^(?:[ \t]*\n)+/, "")
    .replace(/(?:\n[ \t]*)+$/, "");
  return limpio.trim().length > 0 ? limpio : null;
}

export function sanitizarBpm(valor: unknown): number | null {
  if (typeof valor === "number") {
    if (!Number.isFinite(valor) || valor <= 0) return null;
    const redondeado = Math.round(valor);
    return redondeado > 0 && redondeado <= 400 ? redondeado : null;
  }
  if (typeof valor === "string") {
    const num = Number(valor.replace(",", ".").trim());
    if (!Number.isFinite(num) || num <= 0) return null;
    const redondeado = Math.round(num);
    return redondeado > 0 && redondeado <= 400 ? redondeado : null;
  }
  return null;
}

export function sanitizarUrlCancion(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const trimmed = url.replace(/\u00A0/g, " ").trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function normalizarTituloCancion(titulo: string): string {
  return sanitizarTextoCancion(titulo)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function esTituloHimnoNumerado(titulo: string): boolean {
  return REGEX_HIMNO_NUMERADO.test(sanitizarTextoCancion(titulo));
}

export function deduplicarEtiquetas(etiquetas: unknown[]): string[] {
  const vistas = new Set<string>();
  const resultado: string[] = [];
  for (const raw of etiquetas) {
    const limpio = sanitizarTextoCancion(raw).replace(/\s+/g, " ");
    if (!limpio) continue;
    const clave = limpio
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    resultado.push(limpio.slice(0, 48));
  }
  return resultado;
}

function esObjetoPlano(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function extraerLetraHolyrics(lyricsRaw: unknown): string {
  if (!esObjetoPlano(lyricsRaw)) return "";
  const fullText = sanitizarMultilineaOpcional(lyricsRaw.full_text);
  if (fullText) return fullText;
  if (Array.isArray(lyricsRaw.paragraphs)) {
    const bloques: string[] = [];
    for (const p of lyricsRaw.paragraphs) {
      if (!esObjetoPlano(p)) continue;
      const texto = sanitizarMultilineaOpcional(p.text);
      if (texto) bloques.push(texto);
    }
    return bloques.join("\n\n").trim();
  }
  return "";
}

export class HolyricsJsonImportStrategy implements ICancionImportStrategy {
  public readonly formato: FormatoOrigenImportCancion = "HOLYRICS";

  public puedeParsear(raw: unknown): boolean {
    if (!Array.isArray(raw)) return false;
    if (raw.length === 0) return true;
    const primero = raw[0];
    return (
      esObjetoPlano(primero) && ("title" in primero || "lyrics" in primero)
    );
  }

  public parsear(
    raw: unknown,
    opciones?: CancionImportParseOptions
  ): CancionImportParseResult {
    if (!Array.isArray(raw)) {
      throw new Error(
        "El archivo no tiene formato de exportación de Holyrics (se esperaba un arreglo JSON)."
      );
    }
    const etiquetarHimnos = opciones?.etiquetarHimnosNumerados !== false;
    const canciones: CancionImportItem[] = [];
    const advertencias: CancionImportAdvertencia[] = [];
    let omitidasPorValidacion = 0;
    let himnosDetectados = 0;

    raw.forEach((entrada, indice) => {
      if (!esObjetoPlano(entrada)) {
        omitidasPorValidacion += 1;
        advertencias.push({
          indice,
          titulo: null,
          motivo: "Entrada con formato inválido."
        });
        return;
      }

      const titulo = sanitizarTextoCancion(entrada.title).replace(/\s+/g, " ");
      if (!titulo) {
        omitidasPorValidacion += 1;
        advertencias.push({
          indice,
          titulo: null,
          motivo: "Falta el título de la canción."
        });
        return;
      }

      const letraLimpia = extraerLetraHolyrics(entrada.lyrics);
      if (!letraLimpia) {
        omitidasPorValidacion += 1;
        advertencias.push({
          indice,
          titulo,
          motivo: "La canción no contiene letra."
        });
        return;
      }

      const streaming = esObjetoPlano(entrada.streaming)
        ? entrada.streaming
        : null;
      const audio =
        streaming && esObjetoPlano(streaming.audio) ? streaming.audio : null;

      const origenExternoId =
        entrada.id !== undefined &&
        entrada.id !== null &&
        String(entrada.id).trim().length > 0
          ? String(entrada.id).trim().slice(0, 80)
          : null;

      const esHimnoNumerado = esTituloHimnoNumerado(titulo);
      if (esHimnoNumerado) himnosDetectados += 1;

      const etiquetasRaw: unknown[] = [];
      if (esHimnoNumerado && etiquetarHimnos) {
        etiquetasRaw.push("Himno");
      }

      canciones.push({
        origenExternoId,
        titulo: titulo.slice(0, 200),
        tituloNormalizado: normalizarTituloCancion(titulo).slice(0, 220),
        artista: sanitizarTextoOpcional(entrada.artist)?.slice(0, 140) ?? null,
        autor: sanitizarTextoOpcional(entrada.author)?.slice(0, 140) ?? null,
        tonalidadBase:
          sanitizarTextoOpcional(entrada.key)?.slice(0, 16) ?? null,
        bpm: sanitizarBpm(entrada.bpm),
        compas: sanitizarTextoOpcional(entrada.time_sig)?.slice(0, 16) ?? null,
        letraLimpia,
        letraConAcordes: null,
        formatoAcordes: "LINEAS",
        urlYoutube: sanitizarUrlCancion(audio?.youtube),
        urlSpotify: sanitizarUrlCancion(audio?.spotify),
        notas: sanitizarMultilineaOpcional(entrada.note),
        etiquetas: deduplicarEtiquetas(etiquetasRaw),
        esHimnoNumerado
      });
    });

    return {
      formato: this.formato,
      canciones,
      omitidasPorValidacion,
      himnosDetectados,
      conAcordes: 0,
      advertencias
    };
  }
}

export class SamiUnificadoJsonImportStrategy
  implements ICancionImportStrategy
{
  public readonly formato: FormatoOrigenImportCancion = "SAMI_UNIFICADO";

  public puedeParsear(raw: unknown): boolean {
    return (
      esObjetoPlano(raw) &&
      raw.schemaVersion === "sami-cancionero-v1" &&
      Array.isArray(raw.canciones)
    );
  }

  public parsear(
    raw: unknown,
    opciones?: CancionImportParseOptions
  ): CancionImportParseResult {
    if (!this.puedeParsear(raw)) {
      throw new Error(
        "El archivo no coincide con el esquema unificado sami-cancionero-v1."
      );
    }

    const etiquetarHimnos = opciones?.etiquetarHimnosNumerados !== false;
    const lista = (raw as { canciones: unknown[] }).canciones;
    const canciones: CancionImportItem[] = [];
    const advertencias: CancionImportAdvertencia[] = [];
    let omitidasPorValidacion = 0;
    let himnosDetectados = 0;
    let conAcordes = 0;

    lista.forEach((entrada, indice) => {
      if (!esObjetoPlano(entrada)) {
        omitidasPorValidacion += 1;
        advertencias.push({
          indice,
          titulo: null,
          motivo: "Entrada con formato inválido."
        });
        return;
      }

      const titulo = sanitizarTextoCancion(entrada.titulo).replace(/\s+/g, " ");
      if (!titulo) {
        omitidasPorValidacion += 1;
        advertencias.push({
          indice,
          titulo: null,
          motivo: "Falta el título de la canción."
        });
        return;
      }

      const letraLimpia = sanitizarMultilineaOpcional(entrada.letraLimpia);
      const letraConAcordes = sanitizarMultilineaOpcional(
        entrada.letraConAcordes
      );

      if (!letraLimpia && !letraConAcordes) {
        omitidasPorValidacion += 1;
        advertencias.push({
          indice,
          titulo,
          motivo: "La canción no contiene letra ni acordes."
        });
        return;
      }

      const formatoRaw = sanitizarTextoCancion(
        entrada.formatoAcordes
      ).toUpperCase();
      const formatoAcordes: FormatoAcordesDto =
        formatoRaw === "CHORDPRO" ||
        (letraConAcordes !== null && REGEX_CHORDPRO_TAG.test(letraConAcordes))
          ? "CHORDPRO"
          : "LINEAS";

      const esHimnoNumerado = esTituloHimnoNumerado(titulo);
      const etiquetasInput = Array.isArray(entrada.etiquetas)
        ? [...entrada.etiquetas]
        : [];
      const yaTieneHimno = etiquetasInput.some(
        (e) => sanitizarTextoCancion(e).toLowerCase() === "himno"
      );
      if (esHimnoNumerado || yaTieneHimno) {
        himnosDetectados += 1;
      }
      if (esHimnoNumerado && etiquetarHimnos && !yaTieneHimno) {
        etiquetasInput.push("Himno");
      }

      if (letraConAcordes) {
        conAcordes += 1;
      }

      const origenExternoId =
        entrada.origenExternoId !== undefined &&
        entrada.origenExternoId !== null &&
        String(entrada.origenExternoId).trim().length > 0
          ? String(entrada.origenExternoId).trim().slice(0, 80)
          : null;

      canciones.push({
        origenExternoId,
        titulo: titulo.slice(0, 200),
        tituloNormalizado: normalizarTituloCancion(titulo).slice(0, 220),
        artista: sanitizarTextoOpcional(entrada.artista)?.slice(0, 140) ?? null,
        autor: sanitizarTextoOpcional(entrada.autor)?.slice(0, 140) ?? null,
        tonalidadBase:
          sanitizarTextoOpcional(entrada.tonalidadBase)?.slice(0, 16) ?? null,
        bpm: sanitizarBpm(entrada.bpm),
        compas: sanitizarTextoOpcional(entrada.compas)?.slice(0, 16) ?? null,
        letraLimpia: letraLimpia ?? "",
        letraConAcordes,
        formatoAcordes,
        urlYoutube: sanitizarUrlCancion(entrada.urlYoutube),
        urlSpotify: sanitizarUrlCancion(entrada.urlSpotify),
        notas: sanitizarMultilineaOpcional(entrada.notas),
        etiquetas: deduplicarEtiquetas(etiquetasInput),
        esHimnoNumerado
      });
    });

    return {
      formato: this.formato,
      canciones,
      omitidasPorValidacion,
      himnosDetectados,
      conAcordes,
      advertencias
    };
  }
}

const ESTRATEGIAS_IMPORTACION: ICancionImportStrategy[] = [
  new SamiUnificadoJsonImportStrategy(),
  new HolyricsJsonImportStrategy()
];

export function detectarYParsearImportCanciones(
  raw: unknown,
  opciones?: CancionImportParseOptions
): CancionImportParseResult {
  for (const estrategia of ESTRATEGIAS_IMPORTACION) {
    if (estrategia.puedeParsear(raw)) {
      return estrategia.parsear(raw, opciones);
    }
  }
  throw new Error(
    "Formato JSON no reconocido. Subí una exportación de Holyrics (.json) o un Cancionero Unificado SAMI (sami-cancionero-v1)."
  );
}

// ============================================================================
// Transpositor dual de acordes (ChordPro + sobre línea / progresiones)
// ============================================================================

const ESCALA_SOSTENIDOS = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B"
] as const;

const ESCALA_BEMOLES = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B"
] as const;

const MAPA_NOTAS_A_SEMITONO: Record<string, number> = {
  C: 0,
  "B#": 0,
  "C#": 1,
  Db: 1,
  D: 2,
  "D#": 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  "E#": 5,
  "F#": 6,
  Gb: 6,
  G: 7,
  "G#": 8,
  Ab: 8,
  A: 9,
  "A#": 10,
  Bb: 10,
  B: 11,
  Cb: 11
};

const TONALIDADES_CON_BEMOLES = new Set([
  "F",
  "Bb",
  "Eb",
  "Ab",
  "Db",
  "Gb",
  "Cb",
  "Dm",
  "Gm",
  "Cm",
  "Fm",
  "Bbm",
  "Ebm",
  "Abm"
]);

const REGEX_ACORDE_COMPLETO =
  /^([A-G])(#|b)?((?:maj|min|m|M|dim|aug|sus|add|º|ø|°|\+|-)?(?:\d{1,2})?(?:(?:sus|add|maj|min|dim|aug|#|b|\+|-|\(|\))*?\d{0,2})*)(?:\/([A-G])(#|b)?)?$/;

const REGEX_CHORDPRO_CORCHETE = /\[([^\]\r\n]{1,24})\]/g;

const REGEX_PREFIJO_SECCION =
  /^(\s*(?:(?:pre[\s-]*)?coro(?:\s+[IVX\d]+)?|verso(?:\s+[IVX\d]+)?|estrofa(?:\s+[IVX\d]+)?|puente(?:\s+[IVX\d]+)?|intro(?:ducci[oó]n)?|interludio|final|fin|outro|solo|salida|tag|coda|instrumental|vuelta|corte|repite|subida|puente\s+instrumental)(?:\s*\([^)]{1,32}\))?\s*:?\s*(?:\d+\/\d+|[¼½¾])?\s*)/i;

const REGEX_SOLO_SEPARADOR =
  /^(?:[|│┃¦%=\-–—/.,:()[\]{}\^~*<>]+|\d+\/\d+|[¼½¾]|[x×]\d+|\d+[x×]|t:?=?\d*|bpm:?=?\d*|\d+|bis|intro|fin|final|salida|solo|interludio|instrumental|vuelta|corte|tag|coda|coro|verso|estrofa|pre-?coro|puente|piano|guitarra|bajo|bater[ií]a|todos|suave|fuerte|ac[uú]stico|rp\.?|rep\.?)+$/i;

const REGEX_PALABRA_SECCION_INLINE =
  /^(?:intro|fin|final|salida|solo|interludio|instrumental|vuelta|corte|tag|coda|coro|verso|estrofa|pre-?coro|puente|bis|t|bpm|x\d+|\d+x|\(x\d+\)|\(\d+x\))$/i;

const REGEX_METADATA_TECNICA = /\b(?:T|BPM)\s*:?\s*=?\s*\d+\b/gi;
const REGEX_DELIM_IZQ = /^([|│┃¦([{\-–—/]+)/;
const REGEX_DELIM_DER = /([|│┃¦)\]}\-–—.,;:]+)$/;

function separarDelimitadoresToken(token: string): {
  izq: string;
  nucleo: string;
  der: string;
} {
  let resto = token;
  let izq = "";
  let der = "";
  const mIzq = REGEX_DELIM_IZQ.exec(resto);
  if (mIzq) {
    izq = mIzq[1]!;
    resto = resto.slice(izq.length);
  }
  const mDer = REGEX_DELIM_DER.exec(resto);
  if (mDer) {
    der = mDer[1]!;
    resto = resto.slice(0, resto.length - der.length);
  }
  return { izq, nucleo: resto, der };
}

const PALABRAS_ESPANOL_AMBIGUAS = new Set(["A", "E", "a", "e"]);

const SUFIJOS_VALIDOS_COMPLETOS =
  /^(?:maj|min|m|M|dim|aug|sus|add|º|ø|°|\+|-|\d|#|b|\(|\))*$/;

function normalizarMod12(valor: number): number {
  return ((valor % 12) + 12) % 12;
}

export function esAcordeValido(token: string): boolean {
  const limpio = token.trim().replace(/^[(]+|[),.;:]+$/g, "");
  if (!limpio || limpio.length > 18) return false;
  const match = REGEX_ACORDE_COMPLETO.exec(limpio);
  if (!match) return false;

  const [, raiz, accidental = "", sufijo = "", bajoNota, bajoAcc = ""] = match;
  if (!(`${raiz}${accidental}` in MAPA_NOTAS_A_SEMITONO)) return false;
  if (bajoNota && !(`${bajoNota}${bajoAcc}` in MAPA_NOTAS_A_SEMITONO)) {
    return false;
  }
  if (sufijo && !SUFIJOS_VALIDOS_COMPLETOS.test(sufijo)) return false;
  if (
    sufijo &&
    !/^(?:m|M|maj|min|dim|aug|sus|add|º|ø|°|\+|-)?\d*/.test(sufijo)
  ) {
    return false;
  }
  return true;
}

function extraerTonalidadRaiz(tonalidad: string | null | undefined): {
  semitono: number;
  esMenor: boolean;
  normalizada: string;
} | null {
  if (!tonalidad) return null;
  const limpia = tonalidad.trim().replace(/\s+/g, "");
  const match = /^([A-G])(#|b)?(m|min)?/i.exec(limpia);
  if (!match) return null;
  const nota = `${match[1]!.toUpperCase()}${match[2] ?? ""}`;
  if (!(nota in MAPA_NOTAS_A_SEMITONO)) return null;
  const esMenor = Boolean(match[3]);
  return {
    semitono: MAPA_NOTAS_A_SEMITONO[nota]!,
    esMenor,
    normalizada: `${nota}${esMenor ? "m" : ""}`
  };
}

export function prefiereBemoles(
  tonalidadDestino: string | null | undefined,
  tonalidadBase?: string | null
): boolean {
  const destino = extraerTonalidadRaiz(tonalidadDestino);
  if (destino) return TONALIDADES_CON_BEMOLES.has(destino.normalizada);
  const base = extraerTonalidadRaiz(tonalidadBase);
  if (base) return TONALIDADES_CON_BEMOLES.has(base.normalizada);
  return false;
}

export function calcularDeltaSemitonos(
  tonalidadBase: string,
  tonalidadDestino: string
): number {
  const base = extraerTonalidadRaiz(tonalidadBase);
  const destino = extraerTonalidadRaiz(tonalidadDestino);
  if (!base || !destino) return 0;
  return normalizarMod12(destino.semitono - base.semitono);
}

function transponerNota(
  nota: string,
  deltaSemitonos: number,
  usarBemoles = false
): string {
  const semitonoOriginal = MAPA_NOTAS_A_SEMITONO[nota];
  if (semitonoOriginal === undefined) return nota;
  const nuevoSemitono = normalizarMod12(semitonoOriginal + deltaSemitonos);
  return (usarBemoles ? ESCALA_BEMOLES : ESCALA_SOSTENIDOS)[nuevoSemitono]!;
}

export function transponerAcorde(
  acorde: string,
  deltaSemitonos: number,
  usarBemoles = false
): string {
  const delta = normalizarMod12(deltaSemitonos);
  if (delta === 0) return acorde;
  const match = REGEX_ACORDE_COMPLETO.exec(acorde);
  if (!match) return acorde;
  const [, raiz, accidental = "", sufijo = "", bajoNota, bajoAcc = ""] = match;
  const nuevaRaiz = transponerNota(
    `${raiz}${accidental}`,
    delta,
    usarBemoles
  );
  if (bajoNota) {
    const nuevoBajo = transponerNota(
      `${bajoNota}${bajoAcc}`,
      delta,
      usarBemoles
    );
    return `${nuevaRaiz}${sufijo}/${nuevoBajo}`;
  }
  return `${nuevaRaiz}${sufijo}`;
}

export function transponerTonalidad(
  tonalidadBase: string | null | undefined,
  deltaSemitonos: number
): string | null {
  if (!tonalidadBase) return null;
  const delta = normalizarMod12(deltaSemitonos);
  const parsed = extraerTonalidadRaiz(tonalidadBase);
  if (!parsed) return tonalidadBase;
  if (delta === 0) return parsed.normalizada;
  const nuevoSemi = normalizarMod12(parsed.semitono + delta);
  const candidatoBemol =
    ESCALA_BEMOLES[nuevoSemi]! + (parsed.esMenor ? "m" : "");
  const usarBemol = TONALIDADES_CON_BEMOLES.has(candidatoBemol);
  return `${(usarBemol ? ESCALA_BEMOLES : ESCALA_SOSTENIDOS)[nuevoSemi]!}${parsed.esMenor ? "m" : ""}`;
}

function quitarPrefijoSeccion(linea: string): {
  prefijo: string;
  resto: string;
} {
  const match = REGEX_PREFIJO_SECCION.exec(linea);
  if (!match) return { prefijo: "", resto: linea };
  const prefijo = match[1] ?? "";
  return { prefijo, resto: linea.slice(prefijo.length) };
}

export function esLineaDeAcordes(linea: string): boolean {
  if (!linea.trim()) return false;
  const { prefijo, resto } = quitarPrefijoSeccion(linea);
  const tieneBarras = /[|│┃¦]/.test(resto);
  const tienePrefijoExplicito =
    prefijo.trim().length > 0 &&
    /[:|│┃¦]/.test(prefijo + (tieneBarras ? "|" : ""));

  const restoSinMeta = resto.replace(REGEX_METADATA_TECNICA, " ");
  const tokens = restoSinMeta
    .replace(/[│┃¦|]/g, " | ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) return false;

  let acordesCount = 0;
  let acordesNoAmbiguos = 0;
  let palabrasNoAcorde = 0;

  for (const rawToken of tokens) {
    if (REGEX_SOLO_SEPARADOR.test(rawToken)) continue;
    if (REGEX_PALABRA_SECCION_INLINE.test(rawToken)) continue;
    const { nucleo } = separarDelimitadoresToken(rawToken);
    if (!nucleo || REGEX_SOLO_SEPARADOR.test(nucleo)) continue;
    if (REGEX_PALABRA_SECCION_INLINE.test(nucleo)) continue;
    if (esAcordeValido(nucleo)) {
      acordesCount += 1;
      if (!PALABRAS_ESPANOL_AMBIGUAS.has(nucleo)) acordesNoAmbiguos += 1;
    } else {
      palabrasNoAcorde += 1;
    }
  }

  if (acordesCount === 0) return false;
  const proporcion = acordesCount / (acordesCount + palabrasNoAcorde);

  if (tieneBarras) {
    return proporcion >= 0.6 && (acordesNoAmbiguos >= 1 || acordesCount >= 2);
  }
  if (palabrasNoAcorde === 0) {
    if (acordesCount === 1 && PALABRAS_ESPANOL_AMBIGUAS.has(tokens[0]!)) {
      return (
        linea.trim() === tokens[0] &&
        (linea.startsWith(" ") || tienePrefijoExplicito)
      );
    }
    return true;
  }
  if (tienePrefijoExplicito && proporcion >= 0.7 && acordesNoAmbiguos >= 1) {
    return true;
  }
  return acordesNoAmbiguos >= 2 && proporcion >= 0.75;
}

export function esTextoChordPro(texto: string): boolean {
  REGEX_CHORDPRO_CORCHETE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = REGEX_CHORDPRO_CORCHETE.exec(texto)) !== null) {
    if (esAcordeValido(match[1]?.trim() ?? "")) return true;
  }
  return false;
}

function transponerLineaSobreTexto(
  linea: string,
  deltaSemitonos: number,
  usarBemoles = false
): string {
  const delta = normalizarMod12(deltaSemitonos);
  if (delta === 0) return linea;

  const { prefijo, resto } = quitarPrefijoSeccion(linea);
  let resultado = "";
  let i = 0;
  let ajusteEspaciosPendiente = 0;
  const regexToken = /[A-Za-z0-9#bºø°+/()-]+/g;
  regexToken.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regexToken.exec(resto)) !== null) {
    const inicio = match.index;
    const fin = inicio + match[0].length;
    const separador = resto.slice(i, inicio);

    if (ajusteEspaciosPendiente !== 0 && /^[ ]+$/.test(separador)) {
      const nuevoLargo = Math.max(1, separador.length + ajusteEspaciosPendiente);
      resultado += " ".repeat(nuevoLargo);
      ajusteEspaciosPendiente = 0;
    } else if (ajusteEspaciosPendiente !== 0 && separador.includes(" ")) {
      if (ajusteEspaciosPendiente > 0) {
        resultado += separador + " ".repeat(ajusteEspaciosPendiente);
      } else {
        let pendiente = ajusteEspaciosPendiente;
        let sepAjustado = "";
        for (let s = 0; s < separador.length; s += 1) {
          const ch = separador[s]!;
          if (ch === " " && separador[s + 1] === " " && pendiente < 0) {
            pendiente += 1;
            continue;
          }
          sepAjustado += ch;
        }
        resultado += sepAjustado;
      }
      ajusteEspaciosPendiente = 0;
    } else {
      resultado += separador;
    }

    const rawToken = match[0];
    const { izq, nucleo, der } = separarDelimitadoresToken(rawToken);
    if (nucleo && esAcordeValido(nucleo)) {
      const transpuesto = transponerAcorde(nucleo, delta, usarBemoles);
      resultado += `${izq}${transpuesto}${der}`;
      ajusteEspaciosPendiente = nucleo.length - transpuesto.length;
    } else {
      resultado += rawToken;
      ajusteEspaciosPendiente = 0;
    }
    i = fin;
  }

  resultado += resto.slice(i);
  return prefijo + resultado;
}

function transponerLineaChordPro(
  linea: string,
  deltaSemitonos: number,
  usarBemoles = false
): string {
  const delta = normalizarMod12(deltaSemitonos);
  if (delta === 0) return linea;
  return linea.replace(
    REGEX_CHORDPRO_CORCHETE,
    (completo, contenido: string) => {
      const trimmed = contenido.trim();
      if (!esAcordeValido(trimmed)) return completo;
      return `[${transponerAcorde(trimmed, delta, usarBemoles)}]`;
    }
  );
}

export interface TransponerTextoOpciones {
  formato?: FormatoAcordesDto | "AUTO";
  tonalidadBase?: string | null;
  tonalidadDestino?: string | null;
  usarBemoles?: boolean;
}

export function transponerTexto(
  texto: string,
  deltaSemitonos: number,
  opciones?: TransponerTextoOpciones
): string {
  if (!texto) return "";
  const delta =
    opciones?.tonalidadBase && opciones?.tonalidadDestino
      ? calcularDeltaSemitonos(opciones.tonalidadBase, opciones.tonalidadDestino)
      : normalizarMod12(deltaSemitonos);

  if (delta === 0) return texto;

  const tonalidadDestinoCalculada =
    opciones?.tonalidadDestino ??
    transponerTonalidad(opciones?.tonalidadBase, delta);
  const usarBemoles =
    opciones?.usarBemoles ??
    prefiereBemoles(tonalidadDestinoCalculada, opciones?.tonalidadBase);
  const formato: FormatoAcordesDto =
    opciones?.formato && opciones.formato !== "AUTO"
      ? opciones.formato
      : esTextoChordPro(texto)
        ? "CHORDPRO"
        : "LINEAS";

  const lineas = texto.split(/\r?\n/);
  if (formato === "CHORDPRO") {
    return lineas
      .map((linea) => transponerLineaChordPro(linea, delta, usarBemoles))
      .join("\n");
  }
  return lineas
    .map((linea) =>
      esLineaDeAcordes(linea)
        ? transponerLineaSobreTexto(linea, delta, usarBemoles)
        : linea
    )
    .join("\n");
}

export function extraerSoloLetra(
  texto: string,
  formato: FormatoAcordesDto | "AUTO" = "AUTO"
): string {
  if (!texto) return "";
  const modo: FormatoAcordesDto =
    formato !== "AUTO"
      ? formato
      : esTextoChordPro(texto)
        ? "CHORDPRO"
        : "LINEAS";

  const lineas = texto.split(/\r?\n/);
  const salida: string[] = [];

  if (modo === "CHORDPRO") {
    for (const linea of lineas) {
      const limpia = linea
        .replace(REGEX_CHORDPRO_CORCHETE, (completo, contenido: string) =>
          esAcordeValido(contenido.trim()) ? "" : completo
        )
        .replace(/[ \t]+$/g, "");
      if (limpia.trim().length > 0 || salida[salida.length - 1] !== "") {
        salida.push(limpia.trimStart());
      }
    }
    return salida.join("\n").trim();
  }

  for (const linea of lineas) {
    if (esLineaDeAcordes(linea)) continue;
    const limpia = linea.replace(/[ \t]+$/g, "").trimStart();
    if (limpia.length === 0 && salida[salida.length - 1] === "") continue;
    salida.push(limpia);
  }
  return salida.join("\n").trim();
}

export function parsearLineaChordProSegmentos(
  linea: string
): Array<{ acorde: string; texto: string }> {
  const segmentos: Array<{ acorde: string; texto: string }> = [];
  REGEX_CHORDPRO_CORCHETE.lastIndex = 0;
  let ultimoIndice = 0;
  let acordePendiente = "";
  let match: RegExpExecArray | null;

  while ((match = REGEX_CHORDPRO_CORCHETE.exec(linea)) !== null) {
    const antes = linea.slice(ultimoIndice, match.index);
    const contenido = match[1]?.trim() ?? "";

    if (esAcordeValido(contenido)) {
      if (antes.length > 0 || acordePendiente.length > 0) {
        segmentos.push({ acorde: acordePendiente, texto: antes });
      }
      acordePendiente = contenido;
    } else {
      const combinado = `${antes}${match[0]}`;
      segmentos.push({ acorde: acordePendiente, texto: combinado });
      acordePendiente = "";
    }
    ultimoIndice = match.index + match[0].length;
  }

  const resto = linea.slice(ultimoIndice);
  if (resto.length > 0 || acordePendiente.length > 0) {
    segmentos.push({ acorde: acordePendiente, texto: resto });
  }
  return segmentos;
}

export class TranspositorAcordesService {
  public static esAcordeValido = esAcordeValido;
  public static esLineaDeAcordes = esLineaDeAcordes;
  public static esTextoChordPro = esTextoChordPro;
  public static calcularDeltaSemitonos = calcularDeltaSemitonos;
  public static transponerAcorde = transponerAcorde;
  public static transponerTonalidad = transponerTonalidad;
  public static transponerTexto = transponerTexto;
  public static extraerSoloLetra = extraerSoloLetra;
}
