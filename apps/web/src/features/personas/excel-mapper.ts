import type {
  EstadoCivilDto,
  EstadoPersonaDto,
  SexoDto
} from "../../shared/contracts";

export type CampoSamiImportable =
  | "IGNORAR"
  | "nombre"
  | "apellido"
  | "nombreCompleto"
  | "telefono"
  | "email"
  | "fechaNacimiento"
  | "sexo"
  | "estadoCivil"
  | "estado"
  | "fechaVisita"
  | "fechaBautismo"
  | "iglesiaOrigen"
  | "nota";

export interface OpcionCampoSami {
  value: CampoSamiImportable;
  label: string;
}

export const OPCIONES_CAMPO_SAMI: OpcionCampoSami[] = [
  { value: "IGNORAR", label: "— Ignorar esta columna —" },
  { value: "nombre", label: "Nombre" },
  { value: "apellido", label: "Apellido" },
  {
    value: "nombreCompleto",
    label: "Nombre y Apellido (columna combinada)"
  },
  { value: "telefono", label: "Teléfono / WhatsApp (opcional)" },
  { value: "email", label: "Correo electrónico" },
  { value: "fechaNacimiento", label: "Fecha de nacimiento" },
  { value: "sexo", label: "Sexo" },
  { value: "estadoCivil", label: "Estado civil" },
  { value: "estado", label: "Vínculo / ¿Bautizado?" },
  { value: "fechaVisita", label: "Primera visita / Marca temporal" },
  { value: "fechaBautismo", label: "Fecha de bautismo" },
  { value: "iglesiaOrigen", label: "Iglesia de bautismo / origen" },
  { value: "nota", label: "Nota / Observación / Comentario" }
];

function normalizarTexto(val: string): string {
  return val
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Motor heurístico independiente de formato: detecta automáticamente columnas
 * provenientes de cualquier Google Form, Google Sheet, Excel o CSV.
 */
export function autoDetectarMapeoColumnas(
  encabezados: string[]
): Record<string, CampoSamiImportable> {
  const resultado: Record<string, CampoSamiImportable> = {};
  const usados = new Set<CampoSamiImportable>();

  const asignarSiLibre = (col: string, campo: CampoSamiImportable): boolean => {
    if (campo !== "nota" && usados.has(campo)) return false;
    resultado[col] = campo;
    usados.add(campo);
    return true;
  };

  for (const col of encabezados) {
    const n = normalizarTexto(col);
    if (!n) {
      resultado[col] = "IGNORAR";
      continue;
    }

    // 1. Nombre y Apellido combinado (muy típico de Google Forms)
    if (
      (n.includes("nombre") && n.includes("apellido")) ||
      n.includes("nombre completo") ||
      n === "participante" ||
      n === "persona" ||
      n === "alumno" ||
      n === "adolescente"
    ) {
      if (asignarSiLibre(col, "nombreCompleto")) continue;
    }

    // 2. Nombre / Apellido separados
    if (
      (n.includes("nombre") || n.includes("first name")) &&
      !n.includes("iglesia") &&
      !n.includes("padre") &&
      !n.includes("madre") &&
      !n.includes("tutor")
    ) {
      if (asignarSiLibre(col, "nombre")) continue;
    }
    if (n.includes("apellido") || n.includes("last name") || n.includes("surname")) {
      if (asignarSiLibre(col, "apellido")) continue;
    }

    // 3. Teléfono / Celular / WhatsApp
    if (
      n.includes("telef") ||
      n.includes("celu") ||
      n.includes("whatsapp") ||
      n.includes("wsp") ||
      n.includes("movil") ||
      n === "tel" ||
      n.includes("phone") ||
      n.includes("contacto")
    ) {
      if (asignarSiLibre(col, "telefono")) continue;
    }

    // 4. Correo / Email
    if (n.includes("correo") || n.includes("email") || n.includes("e-mail") || n.includes("mail")) {
      if (asignarSiLibre(col, "email")) continue;
    }

    // 5. Fecha de nacimiento / cumpleaños
    if (
      n.includes("nacim") ||
      n.includes("cumple") ||
      n.includes("f. nac") ||
      n.includes("fnac") ||
      n.includes("birth")
    ) {
      if (asignarSiLibre(col, "fechaNacimiento")) continue;
    }

    // 6. Fecha de bautismo
    if (n.includes("fecha") && n.includes("bautis")) {
      if (asignarSiLibre(col, "fechaBautismo")) continue;
    }

    // 7. Iglesia de bautismo / origen
    if (n.includes("iglesia")) {
      if (asignarSiLibre(col, "iglesiaOrigen")) continue;
    }

    // 8. Sexo / Género
    if (n.includes("sexo") || n.includes("genero") || n.includes("gender")) {
      if (asignarSiLibre(col, "sexo")) continue;
    }

    // 9. Estado civil
    if (n.includes("civil") || n.includes("casado") || n.includes("matrimonio")) {
      if (asignarSiLibre(col, "estadoCivil")) continue;
    }

    // 10. Vínculo / Bautizado / Membresía
    if (
      n.includes("bautis") ||
      n.includes("membres") ||
      n.includes("vinculo") ||
      n.includes("estado")
    ) {
      if (asignarSiLibre(col, "estado")) continue;
    }

    // 11. Primera visita / Marca temporal de Google Forms
    if (
      n.includes("visita") ||
      n.includes("marca temporal") ||
      n.includes("timestamp") ||
      n.includes("fecha de registro")
    ) {
      if (asignarSiLibre(col, "fechaVisita")) continue;
    }

    // 12. Notas / Observaciones / Comentarios / Oración
    if (
      n.includes("nota") ||
      n.includes("observ") ||
      n.includes("coment") ||
      n.includes("oracion") ||
      n.includes("peticion") ||
      n.includes("alergia") ||
      n.includes("tutor")
    ) {
      if (asignarSiLibre(col, "nota")) continue;
    }

    resultado[col] = "IGNORAR";
  }

  return resultado;
}

export function dividirNombreCompleto(texto: string): {
  nombre: string;
  apellido: string;
} {
  const limpio = texto.trim().replace(/\s+/g, " ");
  if (!limpio) return { nombre: "", apellido: "" };

  // Si viene como "Apellido, Nombre"
  if (limpio.includes(",")) {
    const [ape, nom] = limpio.split(",", 2);
    return {
      nombre: (nom ?? "").trim(),
      apellido: (ape ?? "").trim()
    };
  }

  const partes = limpio.split(" ");
  if (partes.length === 1) {
    return { nombre: partes[0]!, apellido: "" };
  }
  if (partes.length === 2) {
    return { nombre: partes[0]!, apellido: partes[1]! };
  }
  // 3+ palabras: últimas 1 palabra como apellido por defecto (o si son 4, 2 y 2)
  if (partes.length === 4) {
    return {
      nombre: `${partes[0]} ${partes[1]}`,
      apellido: `${partes[2]} ${partes[3]}`
    };
  }
  return {
    nombre: partes.slice(0, -1).join(" "),
    apellido: partes[partes.length - 1]!
  };
}

/**
 * Parsea fechas provenientes de Excel (serial numérico), Google Forms (DD/MM/YYYY HH:mm:ss),
 * formato argentino (DD/MM/YYYY o DD-MM-YYYY) o ISO (YYYY-MM-DD) devolviendo ISO UTC a mediodía.
 */
export function parsearFechaFlexible(valor: unknown): string | null {
  if (valor === null || valor === undefined || valor === "") return null;

  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    const y = valor.getUTCFullYear();
    const m = String(valor.getUTCMonth() + 1).padStart(2, "0");
    const d = String(valor.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}T12:00:00.000Z`;
  }

  // Número serial de fecha de Excel (ej. 37560 = 31/10/2002)
  if (typeof valor === "number" && Number.isFinite(valor) && valor > 1000 && valor < 100000) {
    const excelEpoch = Date.UTC(1899, 11, 30);
    const fecha = new Date(excelEpoch + Math.floor(valor) * 86400000);
    if (!Number.isNaN(fecha.getTime())) {
      const y = fecha.getUTCFullYear();
      const m = String(fecha.getUTCMonth() + 1).padStart(2, "0");
      const d = String(fecha.getUTCDate()).padStart(2, "0");
      return `${y}-${m}-${d}T12:00:00.000Z`;
    }
  }

  const texto = String(valor).trim();
  if (!texto) return null;

  // YYYY-MM-DD (con o sin hora)
  const isoMatch = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec(texto);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}T12:00:00.000Z`;
    }
  }

  // DD/MM/YYYY o DD-MM-YYYY (con o sin hora de Marca Temporal de Google Forms)
  const latamMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/.exec(texto);
  if (latamMatch) {
    const d = Number(latamMatch[1]);
    const m = Number(latamMatch[2]);
    let y = Number(latamMatch[3]);
    if (y < 100) y += y >= 30 ? 1900 : 2000;
    if (y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}T12:00:00.000Z`;
    }
  }

  return null;
}

export function normalizarSexo(valor: unknown): SexoDto | null {
  if (!valor) return null;
  const n = normalizarTexto(String(valor));
  if (!n) return null;
  if (
    n === "m" ||
    n.startsWith("masc") ||
    n.includes("varon") ||
    n.includes("hombre") ||
    n === "chico"
  ) {
    return "MASCULINO";
  }
  if (
    n === "f" ||
    n.startsWith("fem") ||
    n.includes("mujer") ||
    n === "chica"
  ) {
    return "FEMENINO";
  }
  return null;
}

export function normalizarEstadoCivil(valor: unknown): EstadoCivilDto | null {
  if (!valor) return null;
  const n = normalizarTexto(String(valor));
  if (!n) return null;
  if (n.includes("solter")) return "SOLTERO";
  if (n.includes("casad")) return "CASADO";
  if (n.includes("divorc") || n.includes("separad")) return "DIVORCIADO";
  if (n.includes("viud")) return "VIUDO";
  if (n.includes("union") || n.includes("concub") || n.includes("pareja")) {
    return "UNION_DE_HECHO";
  }
  return null;
}

export function normalizarEstadoPersona(
  valor: unknown
): EstadoPersonaDto | null {
  if (!valor) return null;
  const n = normalizarTexto(String(valor));
  if (!n) return null;
  if (
    n === "si" ||
    n === "yes" ||
    n === "true" ||
    n.includes("miembro") ||
    n.includes("bautiz")
  ) {
    return "MIEMBRO_BAUTIZADO";
  }
  if (n.includes("lider")) return "MIEMBRO_BAUTIZADO";
  if (n.includes("traslad")) return "TRASLADADO";
  if (n.includes("fallec")) return "FALLECIDO";
  if (n.includes("inact")) return "INACTIVO";
  if (n.includes("discip")) return "EN_DISCIPULADO";
  if (n.includes("recur") || n.includes("asist") || n.includes("regular")) {
    return "ASISTENTE_RECURRENTE";
  }
  if (n.includes("visit") || n === "no" || n === "nuevo") {
    return "VISITANTE_NUEVO";
  }
  return null;
}

export function limpiarTelefonoCrudo(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  const texto = String(valor).trim();
  if (!texto) return null;
  const digitos = texto.replace(/\D/g, "");
  if (digitos.length < 7 || digitos.length > 15 || /^0+$/.test(digitos)) {
    return null;
  }
  return texto.startsWith("+") ? `+${digitos}` : digitos;
}

export interface FilaNormalizadaPreview {
  indiceOriginal: number;
  incluida: boolean;
  nombre: string;
  apellido: string;
  telefono: string | null;
  email: string | null;
  fechaNacimiento: string | null;
  sexo: SexoDto | null;
  estadoCivil: EstadoCivilDto | null;
  estado: EstadoPersonaDto | null;
  fechaVisita: string | null;
  fechaBautismo: string | null;
  iglesiaOrigen: string | null;
  nota: string | null;
  advertencias: string[];
  errorBloqueante: string | null;
}

export function transformarFilasConMapeo(
  filasCrudas: Array<Record<string, unknown>>,
  mapeo: Record<string, CampoSamiImportable>
): FilaNormalizadaPreview[] {
  return filasCrudas
    .map((cruda, idx) => {
      let nombre = "";
      let apellido = "";
      let nombreCompletoCrudo = "";
      let telefonoCrudo: unknown = null;
      let emailCrudo = "";
      let fechaNacimiento: string | null = null;
      let sexo: SexoDto | null = null;
      let estadoCivil: EstadoCivilDto | null = null;
      let estado: EstadoPersonaDto | null = null;
      let fechaVisita: string | null = null;
      let fechaBautismo: string | null = null;
      let iglesiaOrigen: string | null = null;
      const notas: string[] = [];

      for (const [col, campo] of Object.entries(mapeo)) {
        if (campo === "IGNORAR") continue;
        const val = cruda[col];
        if (val === null || val === undefined || String(val).trim() === "") {
          continue;
        }
        const texto = String(val).trim();

        switch (campo) {
          case "nombre":
            nombre = texto;
            break;
          case "apellido":
            apellido = texto;
            break;
          case "nombreCompleto":
            nombreCompletoCrudo = texto;
            break;
          case "telefono":
            telefonoCrudo = val;
            break;
          case "email":
            emailCrudo = texto.toLowerCase();
            break;
          case "fechaNacimiento":
            fechaNacimiento = parsearFechaFlexible(val);
            break;
          case "sexo":
            sexo = normalizarSexo(val);
            break;
          case "estadoCivil":
            estadoCivil = normalizarEstadoCivil(val);
            break;
          case "estado":
            estado = normalizarEstadoPersona(val);
            break;
          case "fechaVisita":
            fechaVisita = parsearFechaFlexible(val);
            break;
          case "fechaBautismo":
            fechaBautismo = parsearFechaFlexible(val);
            break;
          case "iglesiaOrigen":
            iglesiaOrigen = texto.slice(0, 150);
            break;
          case "nota":
            notas.push(`${col}: ${texto}`);
            break;
        }
      }

      if ((!nombre || !apellido) && nombreCompletoCrudo) {
        const div = dividirNombreCompleto(nombreCompletoCrudo);
        if (!nombre) nombre = div.nombre;
        if (!apellido) apellido = div.apellido;
      }

      // Ignorar filas completamente vacías al final de la hoja de Excel
      if (
        !nombre &&
        !apellido &&
        !telefonoCrudo &&
        !emailCrudo &&
        !fechaNacimiento
      ) {
        return null;
      }

      const advertencias: string[] = [];
      const telefono = limpiarTelefonoCrudo(telefonoCrudo);
      if (telefonoCrudo && !telefono) {
        advertencias.push("Teléfono con formato inválido (se importará vacío)");
      } else if (!telefono) {
        advertencias.push("Sin teléfono");
      }

      const emailValido =
        emailCrudo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailCrudo)
          ? emailCrudo
          : null;
      if (emailCrudo && !emailValido) {
        advertencias.push("Correo inválido (se omitirá)");
      }

      let errorBloqueante: string | null = null;
      if (!nombre) {
        errorBloqueante = "Falta el nombre";
      } else if (!apellido) {
        errorBloqueante = "Falta el apellido";
      }

      const notaUnida =
        notas.length > 0 ? notas.join(" | ").slice(0, 490) : null;

      return {
        indiceOriginal: idx + 2,
        incluida: errorBloqueante === null,
        nombre,
        apellido,
        telefono,
        email: emailValido,
        fechaNacimiento,
        sexo,
        estadoCivil,
        estado,
        fechaVisita,
        fechaBautismo,
        iglesiaOrigen,
        nota: notaUnida,
        advertencias,
        errorBloqueante
      };
    })
    .filter((f): f is FilaNormalizadaPreview => f !== null);
}
