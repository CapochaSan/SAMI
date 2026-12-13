"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Search,
  Upload,
  X
} from "lucide-react";
import { ChangeEvent, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ImportarPersonasLoteOutput,
  MinisterioWebItemDto,
  RolEnMinisterioDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import {
  coincideTextoNormalizado,
  HighlightedText
} from "../../shared/ui/HighlightedText";
import { PaginationBar } from "../../shared/ui/PaginationBar";
import {
  autoDetectarMapeoColumnas,
  CampoSamiImportable,
  FilaNormalizadaPreview,
  OPCIONES_CAMPO_SAMI,
  transformarFilasConMapeo
} from "./excel-mapper";

export interface ImportarLoteModalProps {
  abierto: boolean;
  ministerios: MinisterioWebItemDto[];
  ministerioPreseleccionadoId?: string | null;
  onCerrar: () => void;
  onImportado: (resultado: ImportarPersonasLoteOutput) => void;
}

type PasoImportacion = "subir" | "mapear" | "revisar" | "resultado";
type FiltroPreviewImportacion = "TODOS" | "VALIDOS" | "PROBLEMAS";

function formatearFechaCortaUtc(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC"
  });
}

export function ImportarLoteModal({
  abierto,
  ministerios,
  ministerioPreseleccionadoId = null,
  onCerrar,
  onImportado
}: ImportarLoteModalProps) {
  const [paso, setPaso] = useState<PasoImportacion>("subir");
  const [nombreArchivo, setNombreArchivo] = useState("");
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [hojas, setHojas] = useState<string[]>([]);
  const [hojaActiva, setHojaActiva] = useState("");
  const [encabezados, setEncabezados] = useState<string[]>([]);
  const [filasCrudas, setFilasCrudas] = useState<
    Array<Record<string, unknown>>
  >([]);
  const [mapeo, setMapeo] = useState<Record<string, CampoSamiImportable>>({});

  // Opciones globales del lote
  const [estadoPorDefecto, setEstadoPorDefecto] = useState<
    | "VISITANTE_NUEVO"
    | "ASISTENTE_RECURRENTE"
    | "EN_DISCIPULADO"
    | "MIEMBRO_BAUTIZADO"
  >("VISITANTE_NUEVO");
  const [politicaDuplicados, setPoliticaDuplicados] = useState<
    "OMITIR" | "ACTUALIZAR_FALTANTES"
  >("ACTUALIZAR_FALTANTES");
  const [ministerioId, setMinisterioId] = useState<string>(
    ministerioPreseleccionadoId ?? ""
  );
  const [busquedaMinisterio, setBusquedaMinisterio] = useState("");
  const [rolEnMinisterio, setRolEnMinisterio] =
    useState<RolEnMinisterioDto>("ASISTENTE_MINISTERIO");

  // Preview editable (tildar / destildar filas) + paginación y filtro rápido
  const [filasPreview, setFilasPreview] = useState<FilaNormalizadaPreview[]>(
    []
  );
  const [filtroPreview, setFiltroPreview] =
    useState<FiltroPreviewImportacion>("TODOS");
  const [previewPage, setPreviewPage] = useState(1);
  const [previewPageSize, setPreviewPageSize] = useState(25);
  const [resultadoPage, setResultadoPage] = useState(1);
  const [resultadoPageSize, setResultadoPageSize] = useState(25);
  const [importando, setImportando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] =
    useState<ImportarPersonasLoteOutput | null>(null);

  useEffect(() => {
    if (abierto) {
      setMinisterioId(ministerioPreseleccionadoId ?? "");
      setBusquedaMinisterio("");
    }
  }, [abierto, ministerioPreseleccionadoId]);

  function reiniciar() {
    setPaso("subir");
    setNombreArchivo("");
    setWorkbook(null);
    setHojas([]);
    setHojaActiva("");
    setEncabezados([]);
    setFilasCrudas([]);
    setMapeo({});
    setBusquedaMinisterio("");
    setFilasPreview([]);
    setFiltroPreview("TODOS");
    setPreviewPage(1);
    setResultadoPage(1);
    setError(null);
    setResultado(null);
  }

  function cerrarModal() {
    if (importando) return;
    reiniciar();
    onCerrar();
  }

  function cargarHojaDesdeWorkbook(wb: XLSX.WorkBook, nombreHoja: string) {
    const ws = wb.Sheets[nombreHoja];
    if (!ws) return;

    const matriz = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: ""
    });
    if (matriz.length < 2) {
      setError(
        "La hoja seleccionada necesita al menos una fila de encabezados y una fila con datos."
      );
      return;
    }

    const rawHeaders = (matriz[0] ?? []).map((h, i) => {
      const txt = String(h ?? "").trim();
      return txt || `Columna ${i + 1}`;
    });

    // Garantizar encabezados únicos
    const conteo = new Map<string, number>();
    const headersUnicos = rawHeaders.map((h) => {
      const n = conteo.get(h) ?? 0;
      conteo.set(h, n + 1);
      return n === 0 ? h : `${h} (${n + 1})`;
    });

    const objetos: Array<Record<string, unknown>> = [];
    for (let r = 1; r < matriz.length; r += 1) {
      const fila = matriz[r] ?? [];
      const tieneAlgunDato = fila.some(
        (c) => c !== null && c !== undefined && String(c).trim() !== ""
      );
      if (!tieneAlgunDato) continue;
      const obj: Record<string, unknown> = {};
      headersUnicos.forEach((h, idx) => {
        obj[h] = fila[idx] ?? "";
      });
      objetos.push(obj);
    }

    if (objetos.length === 0) {
      setError("No encontramos filas con datos en la hoja seleccionada.");
      return;
    }
    if (objetos.length > 500) {
      setError(
        `El archivo tiene ${objetos.length} filas. Por rendimiento, dividilo en lotes de hasta 500 filas.`
      );
      return;
    }

    setHojaActiva(nombreHoja);
    setEncabezados(headersUnicos);
    setFilasCrudas(objetos);
    setMapeo(autoDetectarMapeoColumnas(headersUnicos));
    setError(null);
    setPaso("mapear");
  }

  async function manejarArchivo(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;

    setError(null);
    if (archivo.size > 10 * 1024 * 1024) {
      setError("El archivo supera el tamaño máximo de 10 MB.");
      return;
    }

    try {
      const buffer = await archivo.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array", cellDates: true });
      if (!wb.SheetNames || wb.SheetNames.length === 0) {
        setError("El archivo no contiene hojas legibles.");
        return;
      }
      setNombreArchivo(archivo.name);
      setWorkbook(wb);
      setHojas(wb.SheetNames);
      cargarHojaDesdeWorkbook(wb, wb.SheetNames[0]!);
    } catch {
      setError(
        "No pudimos leer el archivo. Verificá que sea un Excel (.xlsx / .xls) o CSV descargado de Google Sheets."
      );
    }
  }

  function descargarPlantillaEjemplo() {
    const ejemplo = [
      {
        "Nombre y Apellido": "Nombre Apellido 1",
        "Teléfono (opcional)": "+5493572112233",
        "Correo electrónico": "lucas@ejemplo.com",
        "Fecha de nacimiento": "15/05/2010",
        Sexo: "Masculino",
        "¿Bautizado?": "No",
        Observaciones: "Observación de ejemplo (opcional)"
      },
      {
        "Nombre y Apellido": "Nombre Apellido 2",
        "Teléfono (opcional)": "",
        "Correo electrónico": "",
        "Fecha de nacimiento": "22/08/2012",
        Sexo: "Femenino",
        "¿Bautizado?": "No",
        Observaciones: "Sin celular propio"
      }
    ];
    const ws = XLSX.utils.json_to_sheet(ejemplo);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Personas");
    XLSX.writeFile(wb, "SAMI-Plantilla-Importacion.xlsx");
  }

  const tieneMapeoIdentidad = useMemo(() => {
    const vals = Object.values(mapeo);
    return (
      vals.includes("nombreCompleto") ||
      (vals.includes("nombre") && vals.includes("apellido"))
    );
  }, [mapeo]);

  function irARevision() {
    setError(null);
    if (!tieneMapeoIdentidad) {
      setError(
        'Para continuar, asigná al menos "Nombre y Apellido (columna combinada)" o bien "Nombre" y "Apellido".'
      );
      return;
    }
    const preview = transformarFilasConMapeo(filasCrudas, mapeo);
    if (preview.length === 0) {
      setError("No encontramos filas válidas para importar con ese mapeo.");
      return;
    }
    setFilasPreview(preview);
    setFiltroPreview("TODOS");
    setPreviewPage(1);
    setPaso("revisar");
  }

  const ministerioSeleccionado = useMemo(
    () => ministerios.find((m) => m.id === ministerioId) ?? null,
    [ministerios, ministerioId]
  );

  const ministeriosFiltrados = useMemo(() => {
    const q = busquedaMinisterio.trim();
    if (!q) return ministerios;
    return ministerios.filter((m) => coincideTextoNormalizado(m.nombre, q));
  }, [ministerios, busquedaMinisterio]);

  // Conteos globales sobre TODO el archivo importado (independientes de la página visible)
  const resumenPreviewGlobal = useMemo(() => {
    let validas = 0;
    let conErrores = 0;
    let conAdvertencias = 0;
    for (const f of filasPreview) {
      if (f.errorBloqueante) {
        conErrores += 1;
      } else if (f.advertencias.length > 0) {
        conAdvertencias += 1;
      } else {
        validas += 1;
      }
    }
    return {
      total: filasPreview.length,
      validas,
      conErrores,
      conAdvertencias,
      conProblemas: conErrores + conAdvertencias
    };
  }, [filasPreview]);

  const filasPreviewFiltradas = useMemo(() => {
    if (filtroPreview === "VALIDOS") {
      return filasPreview.filter(
        (f) => !f.errorBloqueante && f.advertencias.length === 0
      );
    }
    if (filtroPreview === "PROBLEMAS") {
      return filasPreview.filter(
        (f) => Boolean(f.errorBloqueante) || f.advertencias.length > 0
      );
    }
    return filasPreview;
  }, [filasPreview, filtroPreview]);

  const filasPreviewPaginadas = useMemo(() => {
    const totalPages = Math.max(
      1,
      Math.ceil(filasPreviewFiltradas.length / previewPageSize)
    );
    const safePage = Math.min(Math.max(1, previewPage), totalPages);
    const inicio = (safePage - 1) * previewPageSize;
    return filasPreviewFiltradas.slice(inicio, inicio + previewPageSize);
  }, [filasPreviewFiltradas, previewPage, previewPageSize]);

  const filasSeleccionadas = useMemo(
    () => filasPreview.filter((f) => f.incluida && !f.errorBloqueante),
    [filasPreview]
  );

  const resultadosPaginados = useMemo(() => {
    if (!resultado) return [];
    const inicio = (resultadoPage - 1) * resultadoPageSize;
    return resultado.resultados.slice(inicio, inicio + resultadoPageSize);
  }, [resultado, resultadoPage, resultadoPageSize]);

  async function confirmarImportacion() {
    if (filasSeleccionadas.length === 0) {
      setError("Seleccioná al menos una fila válida para importar.");
      return;
    }
    setError(null);
    setImportando(true);
    try {
      const res = await samiWebApi.importarPersonasLote({
        estadoPorDefecto,
        politicaDuplicados,
        ministerioId: ministerioId || null,
        rolEnMinisterio,
        filas: filasSeleccionadas.map((f) => ({
          nombre: f.nombre,
          apellido: f.apellido,
          telefono: f.telefono,
          email: f.email,
          fechaNacimiento: f.fechaNacimiento,
          sexo: f.sexo,
          estadoCivil: f.estadoCivil,
          estado: f.estado,
          fechaVisita: f.fechaVisita,
          fechaBautismo: f.fechaBautismo,
          iglesiaOrigen: f.iglesiaOrigen,
          nota: f.nota
        }))
      });
      setResultado(res);
      setResultadoPage(1);
      setPaso("resultado");
      onImportado(res);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos completar la importación en este momento."
      );
    } finally {
      setImportando(false);
    }
  }

  const subtituloPorPaso: Record<PasoImportacion, string> = {
    subir:
      "Compatible con cualquier planilla de Google Forms, Google Sheets, Excel (.xlsx) o CSV. Teléfono opcional.",
    mapear: `Archivo: ${nombreArchivo} (${filasCrudas.length} filas). Ajustá qué columna corresponde a cada campo de SAMI.`,
    revisar: `Revisá los datos normalizados antes de guardar (${filasSeleccionadas.length} de ${filasPreview.length} filas listas).`,
    resultado: "Resumen final de la importación por lote."
  };

  return (
    <BottomSheet
      open={abierto}
      wide={paso === "revisar" || paso === "mapear" || paso === "resultado"}
      title="Importar Personas desde Excel / Google Sheets"
      subtitle={subtituloPorPaso[paso]}
      onClose={cerrarModal}
      closeOnBackdropClick={false}
    >
      {error ? (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
        >
          {error}
        </div>
      ) : null}

      {/* PASO 1: SUBIR ARCHIVO */}
      {paso === "subir" ? (
        <div className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#D3CEC3] bg-[#F7F5F0] px-6 py-10 text-center transition hover:border-[#005A70] dark:border-[#3A3E3C] dark:bg-[#242725] dark:hover:border-[#67C6D4]">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
              <Upload className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Elegí tu archivo Excel (.xlsx, .xls) o CSV
              </p>
              <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Exportado desde Google Forms / Google Sheets o cualquier tabla
                propia. No hace falta respetar un orden fijo de columnas.
              </p>
            </div>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
              onChange={(e) => void manejarArchivo(e)}
              className="sr-only"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFECE6] bg-white p-4 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="flex items-center gap-2.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
              <FileSpreadsheet
                className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                aria-hidden="true"
              />
              <span>
                ¿Preferís empezar con un archivo modelo? También podés bajar una
                plantilla sugerida.
              </span>
            </div>
            <button
              type="button"
              onClick={descargarPlantillaEjemplo}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3.5 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Descargar plantilla (.xlsx)</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* PASO 2: MAPEO FLEXIBLE DE COLUMNAS + OPCIONES DE LOTE */}
      {paso === "mapear" ? (
        <div className="space-y-4">
          {hojas.length > 1 && workbook ? (
            <div>
              <label
                htmlFor="imp-hoja"
                className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#78746C]"
              >
                Pestaña del Excel
              </label>
              <select
                id="imp-hoja"
                value={hojaActiva}
                onChange={(e) =>
                  cargarHojaDesdeWorkbook(workbook, e.target.value)
                }
                className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm font-medium text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                {hojas.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-3.5 dark:border-[#2B2E2C] dark:bg-[#242725]/60">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
              Relación de columnas detectadas automáticamente
            </p>
            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {encabezados.map((col) => {
                const ejemplo = String(filasCrudas[0]?.[col] ?? "").trim();
                return (
                  <div
                    key={col}
                    className="grid grid-cols-1 items-center gap-2 rounded-xl border border-[#E6E3DC] bg-white p-2.5 sm:grid-cols-12 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                  >
                    <div className="min-w-0 sm:col-span-6">
                      <p className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {col}
                      </p>
                      <p className="truncate text-xs text-[#78746C] dark:text-[#9E9B93]">
                        Ej: {ejemplo || "(vacío en fila 1)"}
                      </p>
                    </div>
                    <div className="sm:col-span-6">
                      <select
                        aria-label={`Campo SAMI para columna ${col}`}
                        value={mapeo[col] ?? "IGNORAR"}
                        onChange={(e) =>
                          setMapeo((prev) => ({
                            ...prev,
                            [col]: e.target.value as CampoSamiImportable
                          }))
                        }
                        className="min-h-[40px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      >
                        {OPCIONES_CAMPO_SAMI.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Opciones globales del lote */}
          <div className="space-y-3 rounded-xl border border-[#EFECE6] bg-white p-4 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
              Opciones para este lote
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="imp-estado-def"
                  className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Vínculo inicial (si no figura en Excel)
                </label>
                <select
                  id="imp-estado-def"
                  value={estadoPorDefecto}
                  onChange={(e) =>
                    setEstadoPorDefecto(
                      e.target.value as typeof estadoPorDefecto
                    )
                  }
                  className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="VISITANTE_NUEVO">Visitante Nuevo</option>
                  <option value="ASISTENTE_RECURRENTE">
                    Asistente Recurrente
                  </option>
                  <option value="EN_DISCIPULADO">En Discipulado</option>
                  <option value="MIEMBRO_BAUTIZADO">Miembro Bautizado</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="imp-duplicados"
                  className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Si la persona ya existe en SAMI
                </label>
                <select
                  id="imp-duplicados"
                  value={politicaDuplicados}
                  onChange={(e) =>
                    setPoliticaDuplicados(
                      e.target.value as typeof politicaDuplicados
                    )
                  }
                  className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="ACTUALIZAR_FALTANTES">
                    Completar solo datos faltantes
                  </option>
                  <option value="OMITIR">Omitir sin modificar</option>
                </select>
              </div>
            </div>

            {ministerios.length > 0 ? (
              <div className="space-y-3 border-t border-[#EFECE6] pt-3 dark:border-[#2B2E2C]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="imp-buscar-ministerio"
                    className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                  >
                    Sumar todo el lote a un Ministerio (opcional)
                  </label>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                      ministerioSeleccionado
                        ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                        : "bg-[#F2EFE9] text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]"
                    }`}
                  >
                    {ministerioSeleccionado
                      ? "1 seleccionado"
                      : "0 seleccionados"}
                  </span>
                </div>

                {/* Chip persistente del ministerio seleccionado (visible aunque se filtre) */}
                {ministerioSeleccionado ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#B7DDE3] bg-[#E6F2F4]/60 px-3 py-2 dark:border-[#1E4B55] dark:bg-[#005A70]/20">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor:
                            ministerioSeleccionado.colorAcento || "#005A70"
                        }}
                      />
                      <span className="truncate text-sm font-semibold text-[#005A70] dark:text-[#7DD3DF]">
                        {ministerioSeleccionado.nombre}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMinisterioId("")}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-semibold text-[#57534E] transition hover:bg-[#FDECEC] hover:text-[#B91C1C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Quitar</span>
                    </button>
                  </div>
                ) : null}

                {/* Buscador en tiempo real insensible a acentos/mayúsculas */}
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                  />
                  <input
                    id="imp-buscar-ministerio"
                    type="text"
                    value={busquedaMinisterio}
                    onChange={(e) => setBusquedaMinisterio(e.target.value)}
                    placeholder="Buscar ministerio..."
                    aria-label="Buscar ministerio para asignar al lote"
                    className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] pl-9 pr-9 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                  {busquedaMinisterio ? (
                    <button
                      type="button"
                      onClick={() => setBusquedaMinisterio("")}
                      aria-label="Limpiar búsqueda de ministerio"
                      className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#78746C] hover:text-[#1C1B18]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                {/* Lista filtrable de ministerios */}
                <div
                  role="listbox"
                  aria-label="Ministerios disponibles"
                  className="max-h-44 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/50 dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#141514]/50"
                >
                  {!busquedaMinisterio.trim() ? (
                    <button
                      type="button"
                      role="option"
                      aria-selected={ministerioId === ""}
                      onClick={() => setMinisterioId("")}
                      className={`flex min-h-[42px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition ${
                        ministerioId === ""
                          ? "bg-white font-semibold text-[#005A70] dark:bg-[#1C1E1D] dark:text-[#7DD3DF]"
                          : "text-[#6E6B63] hover:bg-white/80 dark:text-[#9E9B93] dark:hover:bg-[#1C1E1D]"
                      }`}
                    >
                      <span>No asignar a ningún ministerio</span>
                      {ministerioId === "" ? (
                        <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : null}
                    </button>
                  ) : null}

                  {ministeriosFiltrados.length === 0 ? (
                    <p className="p-3.5 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      No encontramos ministerios con &ldquo;{busquedaMinisterio}
                      &rdquo;.
                    </p>
                  ) : (
                    ministeriosFiltrados.map((m) => {
                      const sel = ministerioId === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          role="option"
                          aria-selected={sel}
                          onClick={() => setMinisterioId(sel ? "" : m.id)}
                          className={`flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition ${
                            sel
                              ? "bg-[#E6F2F4]/80 font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                              : "bg-white text-[#1C1B18] hover:bg-[#F7F5F0] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{
                                backgroundColor: m.colorAcento || "#005A70"
                              }}
                            />
                            <span className="truncate">
                              <HighlightedText
                                text={m.nombre}
                                query={busquedaMinisterio}
                              />
                            </span>
                          </span>
                          {sel ? (
                            <Check
                              className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#7DD3DF]"
                              aria-hidden="true"
                            />
                          ) : null}
                        </button>
                      );
                    })
                  )}
                </div>

                {ministerioId ? (
                  <div>
                    <label
                      htmlFor="imp-rol-min"
                      className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                    >
                      Rol dentro del ministerio
                    </label>
                    <select
                      id="imp-rol-min"
                      value={rolEnMinisterio}
                      onChange={(e) =>
                        setRolEnMinisterio(
                          e.target.value as RolEnMinisterioDto
                        )
                      }
                      className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                    >
                      <option value="ASISTENTE_MINISTERIO">
                        Asistente (no requiere bautismo)
                      </option>
                      <option value="SERVIDOR_COLABORADOR">
                        Siervo (requiere bautismo)
                      </option>
                      <option value="TITULAR_LIDER">
                        Siervo · Encargado (requiere bautismo)
                      </option>
                    </select>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-between">
            <button
              type="button"
              onClick={reiniciar}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Cambiar archivo</span>
            </button>
            <button
              type="button"
              onClick={irARevision}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white transition hover:bg-[#004657]"
            >
              <span>Previsualizar datos</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* PASO 3: VISTA PREVIA PAGINADA Y CONFIRMACIÓN */}
      {paso === "revisar" ? (
        <div className="space-y-4">
          {/* Resumen global y filtro rápido sobre TODO el lote */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div
              role="tablist"
              aria-label="Filtrar filas de previsualización"
              className="flex flex-wrap items-center gap-1.5"
            >
              {(
                [
                  {
                    id: "TODOS",
                    label: `Todos (${resumenPreviewGlobal.total})`
                  },
                  {
                    id: "VALIDOS",
                    label: `Válidos (${resumenPreviewGlobal.validas})`
                  },
                  {
                    id: "PROBLEMAS",
                    label: `Con errores / advertencias (${resumenPreviewGlobal.conProblemas})`
                  }
                ] as const
              ).map((tab) => {
                const activo = filtroPreview === tab.id;
                const esProblemaConItems =
                  tab.id === "PROBLEMAS" &&
                  resumenPreviewGlobal.conProblemas > 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activo}
                    onClick={() => {
                      setFiltroPreview(tab.id);
                      setPreviewPage(1);
                    }}
                    className={`inline-flex min-h-[38px] items-center rounded-xl border px-3 text-xs font-semibold tabular-nums transition ${
                      activo
                        ? esProblemaConItems
                          ? "border-[#B45309] bg-[#FEF3E6] text-[#92400E] dark:border-amber-500 dark:bg-amber-950/60 dark:text-amber-200"
                          : "border-[#005A70] bg-[#005A70] text-white"
                        : esProblemaConItems
                          ? "border-[#F3D7B3] bg-[#FEF3E6]/60 text-[#B45309] hover:bg-[#FEF3E6] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD39D]"
                          : "border-[#E6E3DC] bg-[#F7F5F0] text-[#57534E] hover:bg-[#EFECE6] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#C8C4BC]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <span className="text-xs font-semibold tabular-nums text-[#005A70] dark:text-[#7DD3DF]">
              {filasSeleccionadas.length} seleccionadas para importar
              {ministerioSeleccionado
                ? ` · Ministerio: ${ministerioSeleccionado.nombre}`
                : ""}
            </span>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            {filasPreviewFiltradas.length === 0 ? (
              <p className="p-6 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                {filtroPreview === "PROBLEMAS"
                  ? "¡Excelente! No se detectaron errores ni advertencias en el archivo."
                  : "No hay filas que coincidan con este filtro."}
              </p>
            ) : (
              <>
                <div className="max-h-80 overflow-auto">
                  <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                    <thead className="sticky top-0 z-10">
                      <tr className="border-b border-[#EFECE6] bg-[#F7F5F0] text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93]">
                        <th className="w-12 px-3 py-2.5">Inc.</th>
                        <th className="px-3 py-2.5">Nombre y Apellido</th>
                        <th className="whitespace-nowrap px-3 py-2.5">
                          Teléfono
                        </th>
                        <th className="whitespace-nowrap px-3 py-2.5">
                          Nacimiento
                        </th>
                        <th className="px-3 py-2.5">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {filasPreviewPaginadas.map((fila) => (
                        <tr
                          key={fila.indiceOriginal}
                          className={
                            fila.errorBloqueante
                              ? "bg-[#FDECEC]/60 dark:bg-red-950/20"
                              : fila.advertencias.length > 0
                                ? "bg-[#FEF3E6]/40 dark:bg-amber-950/15"
                                : "bg-white dark:bg-[#1C1E1D]"
                          }
                        >
                          <td className="px-3 py-2.5">
                            <input
                              type="checkbox"
                              disabled={Boolean(fila.errorBloqueante)}
                              checked={fila.incluida && !fila.errorBloqueante}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setFilasPreview((prev) =>
                                  prev.map((item) =>
                                    item.indiceOriginal === fila.indiceOriginal
                                      ? { ...item, incluida: checked }
                                      : item
                                  )
                                );
                              }}
                              aria-label={`Incluir fila ${fila.indiceOriginal}`}
                              className="h-4 w-4 accent-[#005A70]"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {fila.nombre || "(sin nombre)"}{" "}
                            {fila.apellido || "(sin apellido)"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-sm tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                            {fila.telefono ?? "Sin teléfono"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-sm tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                            {formatearFechaCortaUtc(fila.fechaNacimiento)}
                          </td>
                          <td className="px-3 py-2.5 text-xs">
                            {fila.errorBloqueante ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
                                <AlertTriangle
                                  className="h-3.5 w-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>{fila.errorBloqueante}</span>
                              </span>
                            ) : fila.advertencias.length > 0 ? (
                              <span className="font-medium text-[#B45309] dark:text-amber-300">
                                {fila.advertencias[0]}
                              </span>
                            ) : (
                              <span className="font-semibold text-[#005A70] dark:text-[#67C6D4]">
                                Lista
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <PaginationBar
                  totalItems={filasPreviewFiltradas.length}
                  page={previewPage}
                  pageSize={previewPageSize}
                  pageSizeOptions={[15, 25, 50]}
                  itemLabel="registros"
                  onPageChange={setPreviewPage}
                  onPageSizeChange={setPreviewPageSize}
                />
              </>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-between">
            <button
              type="button"
              disabled={importando}
              onClick={() => setPaso("mapear")}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Ajustar columnas</span>
            </button>

            <button
              type="button"
              disabled={importando || filasSeleccionadas.length === 0}
              onClick={() => void confirmarImportacion()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {importando
                  ? "Importando personas..."
                  : `Importar ${filasSeleccionadas.length} persona(s)`}
              </span>
            </button>
          </div>
        </div>
      ) : null}

      {/* PASO 4: RESULTADO FINAL */}
      {paso === "resultado" && resultado ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#B7DDE3] bg-[#E6F2F4] p-4 text-sm font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
            {resultado.mensaje}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl bg-[#F5F3EE] p-3 text-center dark:bg-[#242725]">
              <p className="text-[11px] font-semibold uppercase text-[#78746C]">
                Creadas
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                {resultado.creadas}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F3EE] p-3 text-center dark:bg-[#242725]">
              <p className="text-[11px] font-semibold uppercase text-[#78746C]">
                Actualizadas
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                {resultado.actualizadas}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F3EE] p-3 text-center dark:bg-[#242725]">
              <p className="text-[11px] font-semibold uppercase text-[#78746C]">
                Omitidas
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                {resultado.omitidas}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F3EE] p-3 text-center dark:bg-[#242725]">
              <p className="text-[11px] font-semibold uppercase text-[#78746C]">
                En ministerio
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                {resultado.asignadasAMinisterio}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#E6E3DC] dark:border-[#2B2E2C]">
            <div className="max-h-60 divide-y divide-[#EFECE6] overflow-y-auto dark:divide-[#2B2E2C]">
              {resultadosPaginados.map((r) => (
                <div
                  key={`${r.indice}-${r.nombreCompleto}`}
                  className="flex items-start justify-between gap-2 px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {r.nombreCompleto}
                    </p>
                    <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                      {r.detalle}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      r.estado === "CREADO"
                        ? "bg-[#E6F2F4] text-[#005A70]"
                        : r.estado === "ACTUALIZADO"
                          ? "bg-[#FEF3E6] text-[#B45309]"
                          : r.estado === "ERROR"
                            ? "bg-[#FDECEC] text-[#B91C1C]"
                            : "bg-[#F2EFE9] text-[#6E6B63]"
                    }`}
                  >
                    {r.estado}
                  </span>
                </div>
              ))}
            </div>

            <PaginationBar
              totalItems={resultado.resultados.length}
              page={resultadoPage}
              pageSize={resultadoPageSize}
              pageSizeOptions={[15, 25, 50]}
              itemLabel="resultados"
              onPageChange={setResultadoPage}
              onPageSizeChange={setResultadoPageSize}
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={cerrarModal}
              className="min-h-[44px] rounded-xl bg-[#005A70] px-6 text-sm font-semibold text-white hover:bg-[#004657]"
            >
              Listo
            </button>
          </div>
        </div>
      ) : null}
    </BottomSheet>
  );
}
