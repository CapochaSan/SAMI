"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CategoriaNotaConfidencialDto,
  CelulaResumenDto,
  MinisterioWebItemDto,
  PersonaListaItemDto,
  ProcesoPastoralResumenDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { SearchableCombobox } from "../../shared/ui/SearchableCombobox";
import { CATEGORIAS_CONSEJERIA } from "./categoria-consejeria";

export interface NuevaNotaConfidencialModalProps {
  abierto: boolean;
  personas: PersonaListaItemDto[];
  ministerios?: MinisterioWebItemDto[];
  celulas?: CelulaResumenDto[];
  procesos?: ProcesoPastoralResumenDto[];
  suscriptasIds?: Set<string>;
  personaFijaId?: string;
  personaFijaNombre?: string;
  initialPersonaId?: string;
  initialProcesoId?: string;
  onCerrar: () => void;
  onSolicitarNuevoProceso?: () => void;
  onCreada: (mensaje: string) => void;
}

export function NuevaNotaConfidencialModal({
  abierto,
  personas,
  ministerios = [],
  celulas = [],
  procesos = [],
  suscriptasIds,
  personaFijaId,
  personaFijaNombre,
  initialPersonaId,
  initialProcesoId,
  onCerrar,
  onSolicitarNuevoProceso,
  onCreada
}: NuevaNotaConfidencialModalProps) {
  const [personaId, setPersonaId] = useState(personaFijaId ?? initialPersonaId ?? "");
  const [procesoId, setProcesoId] = useState(initialProcesoId ?? "");
  const [filtroMinisterioId, setFiltroMinisterioId] = useState("");
  const [filtroCelulaId, setFiltroCelulaId] = useState("");
  const [incluirTodaCongregacion, setIncluirTodaCongregacion] = useState(
    !suscriptasIds || suscriptasIds.size === 0
  );
  const [categoria, setCategoria] =
    useState<CategoriaNotaConfidencialDto>("ACOMPANAMIENTO");
  const [tituloResumen, setTituloResumen] = useState("");
  const [contenido, setContenido] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const procesoSeleccionado = useMemo(
    () =>
      procesoId
        ? procesos.find((p) => p.id === procesoId) ?? null
        : null,
    [procesoId, procesos]
  );

  useEffect(() => {
    if (!abierto) return;
    if (initialPersonaId) {
      setPersonaId(initialPersonaId);
      if (suscriptasIds && !suscriptasIds.has(initialPersonaId)) {
        setIncluirTodaCongregacion(true);
      }
    }
    if (initialProcesoId) {
      setProcesoId(initialProcesoId);
    }
  }, [abierto, initialPersonaId, initialProcesoId, suscriptasIds]);

  const personasOpciones = useMemo(() => {
    const base =
      !incluirTodaCongregacion && suscriptasIds && suscriptasIds.size > 0
        ? personas.filter((p) => suscriptasIds.has(p.id))
        : personas;
    const filtradas = base.filter((p) => {
      if (
        filtroMinisterioId &&
        !(p.ministerios ?? []).some((m) => m.ministerioId === filtroMinisterioId)
      ) {
        return false;
      }
      if (
        filtroCelulaId &&
        !(p.celulas ?? []).some((c) => c.celulaId === filtroCelulaId)
      ) {
        return false;
      }
      return true;
    });
    return filtradas.map((p) => ({
      value: p.id,
      label: p.nombreCompleto,
      hint: suscriptasIds?.has(p.id) ? "En tu seguimiento" : undefined
    }));
  }, [personas, suscriptasIds, incluirTodaCongregacion, filtroMinisterioId, filtroCelulaId]);

  const procesosOpciones = useMemo(
    () =>
      procesos
        .filter((p) => p.esAutor && p.estado === "EN_CURSO")
        .map((p) => ({
          value: p.id,
          label: p.titulo,
          hint: p.participantes.map((x) => x.nombreCompleto).join(", ")
        })),
    [procesos]
  );

  if (!abierto) return null;

  const personaIdEfectivo =
    personaFijaId ??
    (procesoSeleccionado
      ? (procesoSeleccionado.participantes[0]?.personaId ?? personaId)
      : personaId);

  async function manejarSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!personaIdEfectivo && !procesoId) {
      setError(
        "Por favor, seleccioná la persona o un proceso pastoral para la nota."
      );
      return;
    }

    if (contenido.trim().length < 5) {
      setError("El contenido de la nota debe tener al menos 5 caracteres.");
      return;
    }

    setGuardando(true);
    try {
      const res = await samiWebApi.crearNotaConfidencial({
        ...(personaIdEfectivo ? { personaId: personaIdEfectivo } : {}),
        categoria,
        procesoId: procesoId || null,
        ...(tituloResumen.trim().length > 0
          ? { tituloResumen: tituloResumen.trim() }
          : {}),
        contenido: contenido.trim()
      });

      setTituloResumen("");
      setContenido("");
      setProcesoId("");
      if (!personaFijaId) setPersonaId("");
      onCreada(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar la nota confidencial."
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <BottomSheet
      open={abierto}
      title="Nueva Nota Confidencial"
      subtitle="Esta nota se cifra con AES-256-GCM antes de guardarse. Solo vos y quienes autorices explícitamente podrán leerla."
      onClose={onCerrar}
      closeOnBackdropClick={false}
    >
      {error ? (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={(e) => void manejarSubmit(e)} className="space-y-4">
        {personaFijaId ? (
          <div className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0] px-4 py-3 text-base font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]">
            Persona: {personaFijaNombre ?? personaFijaId}
          </div>
        ) : procesoSeleccionado ? (
          <div className="space-y-1.5 rounded-xl border border-[#B7DDE3] bg-[#E6F2F4]/60 p-3.5 dark:border-[#1E4B55] dark:bg-[#0F2A30]/70">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#005A70] dark:text-[#7DD3DF]">
              Asociada a todos los participantes del proceso ({procesoSeleccionado.participantes.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {procesoSeleccionado.participantes.map((part) => (
                <span
                  key={part.personaId}
                  className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#005A70] shadow-xs dark:bg-[#1C1E1D] dark:text-[#7DD3DF]"
                >
                  {part.nombreCompleto}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {(ministerios.length > 0 || celulas.length > 0) ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ministerios.length > 0 ? (
                  <select
                    aria-label="Filtrar persona por ministerio"
                    value={filtroMinisterioId}
                    onChange={(e) => setFiltroMinisterioId(e.target.value)}
                    className="min-h-[38px] rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-xs font-medium text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <option value="">Ministerio: Todos</option>
                    {ministerios.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nombre}
                      </option>
                    ))}
                  </select>
                ) : null}
                {celulas.length > 0 ? (
                  <select
                    aria-label="Filtrar persona por célula"
                    value={filtroCelulaId}
                    onChange={(e) => setFiltroCelulaId(e.target.value)}
                    className="min-h-[38px] rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-xs font-medium text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <option value="">Célula: Todas</option>
                    {celulas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>
            ) : null}
            <SearchableCombobox
              id="nota-persona"
              label="Persona *"
              value={personaId}
              onChange={setPersonaId}
              maxVisible={50}
              placeholder="Escribí nombre o apellido..."
              options={personasOpciones}
            />
            {suscriptasIds && suscriptasIds.size > 0 ? (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#57534E] dark:text-[#C8C4BC]">
                <input
                  type="checkbox"
                  checked={incluirTodaCongregacion}
                  onChange={(e) => setIncluirTodaCongregacion(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#005A70]"
                />
                <span>Incluir toda la congregación</span>
              </label>
            ) : null}
          </div>
        )}

        {procesos.length > 0 || onSolicitarNuevoProceso ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Proceso Pastoral (opcional)
              </span>
              {onSolicitarNuevoProceso ? (
                <button
                  type="button"
                  onClick={onSolicitarNuevoProceso}
                  className="text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                >
                  + Nuevo proceso
                </button>
              ) : null}
            </div>
            <SearchableCombobox
              id="nota-proceso"
              value={procesoId}
              onChange={setProcesoId}
              placeholder="Asociar a un proceso en curso (opcional)..."
              options={procesosOpciones}
            />
          </div>
        ) : null}

        <div>
          <label
            htmlFor="nota-categoria"
            className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            Categoría
          </label>
          <select
            id="nota-categoria"
            value={categoria}
            onChange={(e) =>
              setCategoria(e.target.value as CategoriaNotaConfidencialDto)
            }
            className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
          >
            {CATEGORIAS_CONSEJERIA.map((cat) => (
              <option key={cat.valor} value={cat.valor}>
                {cat.etiqueta}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="nota-titulo"
            className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            Título resumen neutro (opcional)
          </label>
          <input
            id="nota-titulo"
            type="text"
            maxLength={120}
            value={tituloResumen}
            onChange={(e) => setTituloResumen(e.target.value)}
            placeholder="Ej. Entrevista de acompañamiento semanal"
            className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
          />
        </div>

        <div>
          <label
            htmlFor="nota-contenido"
            className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            Contenido confidencial *
          </label>
          <textarea
            id="nota-contenido"
            rows={5}
            required
            value={contenido}
            onChange={(e) => setContenido(e.target.value)}
            placeholder="Escribí aquí el detalle pastoral reservado..."
            className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
          />
        </div>

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCerrar}
            className="min-h-[48px] rounded-xl bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando}
            className="min-h-[48px] rounded-xl bg-[#005A70] px-6 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
          >
            {guardando ? "Cifrando y guardando..." : "Guardar Nota Cifrada"}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
