import type { FormatoAcordes } from "./import-strategies";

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

export const TONALIDADES_PRINCIPALES = [
  "C",
  "C#",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
  "Am",
  "Bm",
  "Cm",
  "Dm",
  "Em",
  "Fm",
  "F#m",
  "Gm"
] as const;

// Acorde en notación anglosajona (C, F#m7, Bbmaj7, Gsus4, D/F#, A7sus4, Em9, Cdim, etc.)
const REGEX_ACORDE_COMPLETO =
  /^([A-G])(#|b)?((?:maj|min|m|M|dim|aug|sus|add|º|ø|°|\+|-)?(?:\d{1,2})?(?:(?:sus|add|maj|min|dim|aug|#|b|\+|-|\(|\))*?\d{0,2})*)(?:\/([A-G])(#|b)?)?$/;

const REGEX_CHORDPRO_CORCHETE = /\[([^\]\r\n]{1,24})\]/g;

// Prefijos comunes de sección en cancioneros Word/LaCuerda/PDF
const REGEX_PREFIJO_SECCION =
  /^(\s*(?:(?:pre[\s-]*)?coro(?:\s+[IVX\d]+)?|verso(?:\s+[IVX\d]+)?|estrofa(?:\s+[IVX\d]+)?|puente(?:\s+[IVX\d]+)?|intro(?:ducci[oó]n)?|interludio|final|fin|outro|solo|salida|tag|coda|instrumental|vuelta|corte|repite|subida|puente\s+instrumental)(?:\s*\([^)]{1,32}\))?\s*:?\s*(?:\d+\/\d+|[¼½¾])?\s*)/i;

const REGEX_SOLO_SEPARADOR =
  /^(?:[|│┃¦%=\-–—/.,:()[\]{}\^~*<>]+|\d+\/\d+|[¼½¾]|[x×]\d+|\d+[x×]|t:?=?\d*|bpm:?=?\d*|\d+|bis|intro|fin|final|salida|solo|interludio|instrumental|vuelta|corte|tag|coda|coro|verso|estrofa|pre-?coro|puente|piano|guitarra|bajo|bater[ií]a|todos|suave|fuerte|ac[uú]stico|rp\.?|rep\.?)+$/i;

const REGEX_PALABRA_SECCION_INLINE =
  /^(?:intro|fin|final|salida|solo|interludio|instrumental|vuelta|corte|tag|coda|coro|verso|estrofa|pre-?coro|puente|bis|t|bpm|x\d+|\d+x|\(x\d+\)|\(\d+x\))$/i;

const REGEX_METADATA_TECNICA =
  /\b(?:T|BPM)\s*:?\s*=?\s*\d+\b/gi;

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

// Palabras ambiguas en español que NO deben activar detección de línea de acordes por sí solas
const PALABRAS_ESPANOL_AMBIGUAS = new Set(["A", "E", "a", "e"]);

const SUFIJOS_VALIDOS_COMPLETOS =
  /^(?:maj|min|m|M|dim|aug|sus|add|º|ø|°|\+|-|\d|#|b|\(|\))*$/;

export function normalizarMod12(valor: number): number {
  return ((valor % 12) + 12) % 12;
}

export function esAcordeValido(token: string): boolean {
  const limpio = token.trim().replace(/^[(]+|[),.;:]+$/g, "");
  if (!limpio || limpio.length > 18) return false;
  const match = REGEX_ACORDE_COMPLETO.exec(limpio);
  if (!match) return false;

  const [, raiz, accidental = "", sufijo = "", bajoNota, bajoAcc = ""] = match;
  const notaRaiz = `${raiz}${accidental}`;
  if (!(notaRaiz in MAPA_NOTAS_A_SEMITONO)) return false;

  if (bajoNota) {
    const notaBajo = `${bajoNota}${bajoAcc}`;
    if (!(notaBajo in MAPA_NOTAS_A_SEMITONO)) return false;
  }

  if (sufijo && !SUFIJOS_VALIDOS_COMPLETOS.test(sufijo)) {
    return false;
  }

  // Evitar falsos positivos como "Am" sin contexto? No, "Am" sí es acorde válido,
  // pero exigimos mayúscula inicial (ya garantizada por [A-G]) y si es letra minúscula en medio no matchea.
  // Evitar sufijos absurdamente largos sin números/calidades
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
  if (destino) {
    return TONALIDADES_CON_BEMOLES.has(destino.normalizada);
  }
  const base = extraerTonalidadRaiz(tonalidadBase);
  if (base) {
    return TONALIDADES_CON_BEMOLES.has(base.normalizada);
  }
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

export function transponerNota(
  nota: string,
  deltaSemitonos: number,
  usarBemoles = false
): string {
  const semitonoOriginal = MAPA_NOTAS_A_SEMITONO[nota];
  if (semitonoOriginal === undefined) return nota;
  const nuevoSemitono = normalizarMod12(semitonoOriginal + deltaSemitonos);
  const escala = usarBemoles ? ESCALA_BEMOLES : ESCALA_SOSTENIDOS;
  return escala[nuevoSemitono]!;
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
  const usarBemolSostenido =
    ESCALA_BEMOLES[nuevoSemi]! + (parsed.esMenor ? "m" : "");
  const usarBemol = TONALIDADES_CON_BEMOLES.has(usarBemolSostenido);
  const escala = usarBemol ? ESCALA_BEMOLES : ESCALA_SOSTENIDOS;
  return `${escala[nuevoSemi]!}${parsed.esMenor ? "m" : ""}`;
}

function quitarPrefijoSeccion(linea: string): {
  prefijo: string;
  resto: string;
} {
  const match = REGEX_PREFIJO_SECCION.exec(linea);
  if (!match) {
    return { prefijo: "", resto: linea };
  }
  const prefijo = match[1] ?? "";
  return { prefijo, resto: linea.slice(prefijo.length) };
}

function tokenizarParaEvaluacion(fragmento: string): string[] {
  // Separar alrededor de barras ASCII y Unicode (│) y espacios
  return fragmento
    .replace(/[│┃¦|]/g, " | ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export function esLineaDeAcordes(linea: string): boolean {
  const sinEspacios = linea.trim();
  if (!sinEspacios) return false;

  const { prefijo, resto } = quitarPrefijoSeccion(linea);
  const tieneBarras = /[|│┃¦]/.test(resto);
  const tienePrefijoExplicito =
    prefijo.trim().length > 0 &&
    /[:|│┃¦]/.test(prefijo + (tieneBarras ? "|" : ""));

  // Descontar anotaciones técnicas tipo "T: 136", "BPM: 84", "T=120"
  const restoSinMeta = resto.replace(REGEX_METADATA_TECNICA, " ");
  const tokens = tokenizarParaEvaluacion(restoSinMeta);
  if (tokens.length === 0) return false;

  let acordesCount = 0;
  let acordesNoAmbiguos = 0;
  let palabrasNoAcorde = 0;

  for (const rawToken of tokens) {
    if (REGEX_SOLO_SEPARADOR.test(rawToken)) continue;
    if (REGEX_PALABRA_SECCION_INLINE.test(rawToken)) continue;

    // Aceptar delimitadores pegados a izquierda o derecha: G/B-, -C, |C/F|, (A/C#)
    const { nucleo } = separarDelimitadoresToken(rawToken);
    if (!nucleo || REGEX_SOLO_SEPARADOR.test(nucleo)) continue;
    if (REGEX_PALABRA_SECCION_INLINE.test(nucleo)) continue;

    if (esAcordeValido(nucleo)) {
      acordesCount += 1;
      if (!PALABRAS_ESPANOL_AMBIGUAS.has(nucleo)) {
        acordesNoAmbiguos += 1;
      }
    } else {
      palabrasNoAcorde += 1;
    }
  }

  if (acordesCount === 0) return false;

  const totalEvaluados = acordesCount + palabrasNoAcorde;
  const proporcionAcordes = acordesCount / totalEvaluados;

  if (tieneBarras) {
    return (
      proporcionAcordes >= 0.6 && (acordesNoAmbiguos >= 1 || acordesCount >= 2)
    );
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

  if (
    tienePrefijoExplicito &&
    proporcionAcordes >= 0.7 &&
    acordesNoAmbiguos >= 1
  ) {
    return true;
  }

  if (acordesNoAmbiguos >= 2 && proporcionAcordes >= 0.75) {
    return true;
  }

  return false;
}

export function esTextoChordPro(texto: string): boolean {
  REGEX_CHORDPRO_CORCHETE.lastIndex = 0;
  let match: RegExpExecArray | null;
  let encontrados = 0;
  while ((match = REGEX_CHORDPRO_CORCHETE.exec(texto)) !== null) {
    const contenido = match[1]?.trim() ?? "";
    if (esAcordeValido(contenido)) {
      encontrados += 1;
      if (encontrados >= 1) return true;
    }
  }
  return false;
}

export function transponerLineaSobreTexto(
  linea: string,
  deltaSemitonos: number,
  usarBemoles = false
): string {
  const delta = normalizarMod12(deltaSemitonos);
  if (delta === 0) return linea;

  const { prefijo, resto } = quitarPrefijoSeccion(linea);
  // Preservar barras, guiones, espacios y palabras de sección; transponer cada acorde compensando espacios a la derecha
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
      // No colapsar el espacio único antes de separadores rítmicos / metadata ("   T: 136")
      const nuevoLargo = Math.max(1, separador.length + ajusteEspaciosPendiente);
      resultado += " ".repeat(nuevoLargo);
      ajusteEspaciosPendiente = 0;
    } else if (ajusteEspaciosPendiente !== 0 && separador.includes(" ")) {
      if (ajusteEspaciosPendiente > 0) {
        resultado += separador + " ".repeat(ajusteEspaciosPendiente);
      } else {
        // Recortar únicamente espacios duplicados consecutivos para nunca pegar ni destruir símbolos rítmicos (ej. " ^^ ")
        let pendiente = ajusteEspaciosPendiente;
        let sepAjustado = "";
        for (let s = 0; s < separador.length; s += 1) {
          const ch = separador[s]!;
          const sig = separador[s + 1];
          if (ch === " " && sig === " " && pendiente < 0) {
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
      const tokenFinal = `${izq}${transpuesto}${der}`;
      resultado += tokenFinal;
      // Si creció en 1 caracter (G -> G#), restamos 1 espacio a la derecha (solo si hay 2+);
      // si se achicó (F# -> G), sumamos 1 espacio para mantener alineación horizontal.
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

export function transponerLineaChordPro(
  linea: string,
  deltaSemitonos: number,
  usarBemoles = false
): string {
  const delta = normalizarMod12(deltaSemitonos);
  if (delta === 0) return linea;

  return linea.replace(REGEX_CHORDPRO_CORCHETE, (completo, contenido: string) => {
    const trimmed = contenido.trim();
    if (!esAcordeValido(trimmed)) {
      return completo;
    }
    return `[${transponerAcorde(trimmed, delta, usarBemoles)}]`;
  });
}

export interface TransponerTextoOpciones {
  formato?: FormatoAcordes | "AUTO";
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

  const formato: FormatoAcordes =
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
    .map((linea) => {
      if (esLineaDeAcordes(linea)) {
        return transponerLineaSobreTexto(linea, delta, usarBemoles);
      }
      return linea;
    })
    .join("\n");
}

export function extraerSoloLetra(
  texto: string,
  formato: FormatoAcordes | "AUTO" = "AUTO"
): string {
  if (!texto) return "";
  const modo: FormatoAcordes =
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

export class TranspositorAcordesService {
  public static esAcordeValido(token: string): boolean {
    return esAcordeValido(token);
  }

  public static esLineaDeAcordes(linea: string): boolean {
    return esLineaDeAcordes(linea);
  }

  public static esTextoChordPro(texto: string): boolean {
    return esTextoChordPro(texto);
  }

  public static calcularDeltaSemitonos(
    tonalidadBase: string,
    tonalidadDestino: string
  ): number {
    return calcularDeltaSemitonos(tonalidadBase, tonalidadDestino);
  }

  public static transponerAcorde(
    acorde: string,
    deltaSemitonos: number,
    usarBemoles = false
  ): string {
    return transponerAcorde(acorde, deltaSemitonos, usarBemoles);
  }

  public static transponerTonalidad(
    tonalidadBase: string | null | undefined,
    deltaSemitonos: number
  ): string | null {
    return transponerTonalidad(tonalidadBase, deltaSemitonos);
  }

  public static transponerTexto(
    texto: string,
    deltaSemitonos: number,
    opciones?: TransponerTextoOpciones
  ): string {
    return transponerTexto(texto, deltaSemitonos, opciones);
  }

  public static extraerSoloLetra(
    texto: string,
    formato: FormatoAcordes | "AUTO" = "AUTO"
  ): string {
    return extraerSoloLetra(texto, formato);
  }

  public transponerTexto(
    texto: string,
    deltaSemitonos: number,
    opciones?: TransponerTextoOpciones
  ): string {
    return transponerTexto(texto, deltaSemitonos, opciones);
  }

  public extraerSoloLetra(
    texto: string,
    formato: FormatoAcordes | "AUTO" = "AUTO"
  ): string {
    return extraerSoloLetra(texto, formato);
  }
}
