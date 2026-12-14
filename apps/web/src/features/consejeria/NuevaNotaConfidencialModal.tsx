"use client";

import { FormEvent, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CategoriaNotaConfidencialDto,
  PersonaListaItemDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import {
  CATEGORIAS_CONSEJERIA,
  normalizarTextoConsejeria
} from "./categoria-consejeria";

export interface NuevaNotaConfidencialModalProps {
  abierto: boolean;
  personas: PersonaListaItemDto[];
  personaFijaId?: string;
  personaFijaNombre?: string;
  onCerrar: () => void;
  onCreada: (mensaje: string) => void;
}

export function NuevaNotaConfidencialModal({
  abierto,
  personas,
  personaFijaId,
  personaFijaNombre,
  onCerrar,
  onCreada
}: NuevaNotaConfidencialModalProps) {
  const [personaId, setPersonaId] = useState(personaFijaId ?? "");
  const [busquedaPersona, setBusquedaPersona] = useState("");
  const [categoria, setCategoria] =
    useState<CategoriaNotaConfidencialDto>("ACOMPANAMIENTO");
  const [tituloResumen, setTituloResumen] = useState("");
  const [contenido, setContenido] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const personasFiltradas = useMemo(() => {
    const q = normalizarTextoConsejeria(busquedaPersona.trim());
    return personas
      .filter((p) =>
        q ? normalizarTextoConsejeria(p.nombreCompleto).includes(q) : true
      )
      .slice(0, 100);
  }, [personas, busquedaPersona]);

  if (!abierto) return null;

  const personaIdEfectivo = personaFijaId ?? personaId;

  async function manejarSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!personaIdEfectivo) {
      setError(
        "Por favor, seleccioná la persona a la que corresponde la nota."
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
        personaId: personaIdEfectivo,
        categoria,
        ...(tituloResumen.trim().length > 0
          ? { tituloResumen: tituloResumen.trim() }
          : {}),
        contenido: contenido.trim()
      });

      setTituloResumen("");
      setContenido("");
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
        ) : (
          <div>
            <label
              htmlFor="nota-persona"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Persona *
            </label>
            <input
              type="text"
              value={busquedaPersona}
              onChange={(e) => setBusquedaPersona(e.target.value)}
              placeholder="Buscar persona por nombre o apellido..."
              className="mb-2 min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
            <select
              id="nota-persona"
              value={personaId}
              onChange={(e) => setPersonaId(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            >
              <option value="">-- Seleccioná una persona --</option>
              {personasFiltradas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombreCompleto}
                </option>
              ))}
            </select>
          </div>
        )}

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
            value={tituloResumen}
            onChange={(e) => setTituloResumen(e.target.value)}
            placeholder="Ej. Encuentro de consejería #1"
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
            value={contenido}
            onChange={(e) => setContenido(e.target.value)}
            placeholder="Escribí aquí las notas del acompañamiento pastoral..."
            className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-3.5 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
          />
        </div>

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCerrar}
            disabled={guardando}
            className="min-h-[48px] rounded-xl bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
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
