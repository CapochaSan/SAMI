export type FormatoAcordes = "LINEAS" | "CHORDPRO";

export type ModoDuplicadoImportacion =
  | "OMITIR"
  | "COMPLETAR_VACIOS"
  | "ACTUALIZAR_LETRA";

export type FormatoOrigenImportCancion = "HOLYRICS" | "SAMI_UNIFICADO";

export interface CancionImportItem {
  origenExternoId: string | null;
  titulo: string;
  tituloNormalizado: string;
  artista: string | null;
  autor: string | null;
  tonalidadBase: string | null;
  bpm: number | null;
  compas: string | null;
  letraLimpia: string;
  letraConAcordes: string | null;
  formatoAcordes: FormatoAcordes;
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
      const formatoAcordes: FormatoAcordes =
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
