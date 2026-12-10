"use client";

import { FormEvent, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CategoriaNotaConfidencialDto,
  PersonaListaItemDto
} from "../../shared/contracts";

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
  const [categoria, setCategoria] =
    useState<CategoriaNotaConfidencialDto>("CONSEJERIA_PASTORAL");
  const [tituloResumen, setTituloResumen] = useState("");
  const [contenido, setContenido] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  if (!abierto) return null;

  const personaIdEfectivo = personaFijaId ?? personaId;

  async function manejarSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!personaIdEfectivo) {
      setError("Por favor, seleccioná la persona a la que corresponde la nota.");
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
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl sm:p-8">
        <h2 className="text-2xl font-bold text-[#0F172A]">
          Nueva Nota Confidencial (RN-06)
        </h2>
        <p className="mt-1 text-base text-slate-600">
          Esta nota se cifra con AES-256-GCM antes de guardarse. Solo vos y
          quienes autorices explícitamente podrán leerla.
        </p>

        {error ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-300 bg-red-50 p-4 text-base font-semibold text-red-900"
          >
            {error}
          </div>
        ) : null}

        <form onSubmit={(e) => void manejarSubmit(e)} className="mt-5 space-y-5">
          {personaFijaId ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-base font-bold text-[#0F172A]">
              Persona: {personaFijaNombre ?? personaFijaId}
            </div>
          ) : (
            <div>
              <label
                htmlFor="nota-persona"
                className="mb-2 block text-lg font-semibold text-[#0F172A]"
              >
                Persona *
              </label>
              <select
                id="nota-persona"
                value={personaId}
                onChange={(e) => setPersonaId(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border-[1.5px] border-slate-400 bg-white px-4 text-lg text-[#0F172A]"
              >
                <option value="">-- Seleccioná una persona --</option>
                {personas.map((p) => (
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
              className="mb-2 block text-lg font-semibold text-[#0F172A]"
            >
              Categoría
            </label>
            <select
              id="nota-categoria"
              value={categoria}
              onChange={(e) =>
                setCategoria(e.target.value as CategoriaNotaConfidencialDto)
              }
              className="min-h-[48px] w-full rounded-xl border-[1.5px] border-slate-400 bg-white px-4 text-lg text-[#0F172A]"
            >
              <option value="CONSEJERIA_PASTORAL">Consejería Pastoral</option>
              <option value="FAMILIAR">Familiar</option>
              <option value="SALUD_EMOCIONAL">Salud Emocional</option>
              <option value="DISCIPLINA_RESTAURACION">
                Disciplina y Restauración
              </option>
              <option value="OTRA">Otra</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="nota-titulo"
              className="mb-2 block text-lg font-semibold text-[#0F172A]"
            >
              Título resumen neutro (opcional)
            </label>
            <input
              id="nota-titulo"
              type="text"
              value={tituloResumen}
              onChange={(e) => setTituloResumen(e.target.value)}
              placeholder="Ej. Encuentro de consejería #1"
              className="min-h-[48px] w-full rounded-xl border-[1.5px] border-slate-400 bg-white px-4 text-lg text-[#0F172A]"
            />
          </div>

          <div>
            <label
              htmlFor="nota-contenido"
              className="mb-2 block text-lg font-semibold text-[#0F172A]"
            >
              Contenido confidencial *
            </label>
            <textarea
              id="nota-contenido"
              rows={5}
              value={contenido}
              onChange={(e) => setContenido(e.target.value)}
              placeholder="Escribí aquí las notas del acompañamiento pastoral..."
              className="w-full rounded-xl border-[1.5px] border-slate-400 bg-white p-4 text-lg text-[#0F172A]"
            />
          </div>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onCerrar}
              disabled={guardando}
              className="min-h-[48px] rounded-xl border-[1.5px] border-slate-400 px-5 text-base font-bold text-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="min-h-[48px] rounded-xl bg-brand-petrol px-6 text-base font-bold text-white hover:bg-brand-petrol-dark disabled:opacity-60"
            >
              {guardando ? "Cifrando y guardando..." : "Guardar Nota Cifrada"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
