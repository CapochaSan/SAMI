"use client";

import { useDroppable } from "@dnd-kit/core";
import Link from "next/link";
import {
  MinisterioWebItemDto,
  PersonaListaItemDto,
  RolEnMinisterioDto
} from "../../shared/contracts";

interface DropZoneProps {
  ministerioId: string;
  rol: RolEnMinisterioDto;
  titulo: string;
  subtitulo: string;
  integrantes: MinisterioWebItemDto["integrantesActivos"];
  mapaPersonas: Map<string, PersonaListaItemDto>;
  quitandoKey: string | null;
  onQuitar: (
    ministerio: MinisterioWebItemDto,
    personaId: string,
    personaNombre: string
  ) => void;
  ministerio: MinisterioWebItemDto;
}

function DropZoneRol({
  ministerioId,
  rol,
  titulo,
  subtitulo,
  integrantes,
  mapaPersonas,
  quitandoKey,
  onQuitar,
  ministerio
}: DropZoneProps) {
  const droppableId = `drop:${ministerioId}:${rol}`;
  const { setNodeRef, isOver } = useDroppable({
    id: droppableId,
    data: { ministerioId, rol }
  });

  return (
    <div
      ref={setNodeRef}
      className={`rounded-xl border-2 border-dashed p-3.5 transition ${
        isOver
          ? "border-brand-petrol bg-brand-petrol/10 dark:border-brand-teal dark:bg-brand-teal/15"
          : "border-[#E7E5E0] bg-[#F9F7F3] dark:border-[#2E3331] dark:bg-[#141615]"
      }`}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div>
          <p className="text-base font-bold text-[#18181B] dark:text-[#F4F4F5]">
            {titulo}
          </p>
          <p className="text-xs text-[#57534E] dark:text-stone-400">
            {subtitulo}
          </p>
        </div>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-brand-petrol dark:bg-[#1E2120] dark:text-brand-teal">
          {integrantes.length}
        </span>
      </div>

      {integrantes.length === 0 ? (
        <p className="py-3 text-center text-sm font-medium text-[#57534E] dark:text-stone-400">
          {isOver
            ? "Soltá aquí para asignar"
            : "Soltá una persona aquí o usá «Asignar»"}
        </p>
      ) : (
        <ul className="space-y-2">
          {integrantes.map((int) => {
            const persona = mapaPersonas.get(int.personaId);
            const nombreMostrar = persona?.nombreCompleto ?? int.personaId;
            const key = `${ministerioId}:${int.personaId}`;
            const estaQuitando = quitandoKey === key;

            return (
              <li
                key={key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E7E5E0] bg-white px-3.5 py-2.5 dark:border-[#2E3331] dark:bg-[#1E2120]"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/personas/${int.personaId}`}
                    className="block truncate text-base font-bold text-[#18181B] hover:text-brand-petrol hover:underline dark:text-[#F4F4F5] dark:hover:text-brand-teal"
                  >
                    {nombreMostrar}
                  </Link>
                  {int.esExcepcionAutorizada ? (
                    <span className="mt-1 inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                      Excepción autorizada
                    </span>
                  ) : null}
                </div>

                <button
                  type="button"
                  disabled={estaQuitando}
                  onClick={() => onQuitar(ministerio, int.personaId, nombreMostrar)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[#E7E5E0] px-2.5 text-sm font-semibold text-[#57534E] transition hover:border-red-300 hover:bg-red-50 hover:text-red-800 disabled:opacity-50 dark:border-[#2E3331] dark:text-stone-300 dark:hover:border-red-800 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                >
                  <span aria-hidden="true">✕</span>
                  <span>{estaQuitando ? "Quitando..." : "Quitar"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export interface MinisterioBoardCardProps {
  ministerio: MinisterioWebItemDto;
  mapaPersonas: Map<string, PersonaListaItemDto>;
  quitandoKey: string | null;
  onQuitar: (
    ministerio: MinisterioWebItemDto,
    personaId: string,
    personaNombre: string
  ) => void;
  onSumarClick: (ministerioId: string) => void;
}

export function MinisterioBoardCard({
  ministerio,
  mapaPersonas,
  quitandoKey,
  onQuitar,
  onSumarClick
}: MinisterioBoardCardProps) {
  const titulares = ministerio.integrantesActivos.filter(
    (i) => i.rolEnMinisterio === "TITULAR_LIDER"
  );
  const servidores = ministerio.integrantesActivos.filter(
    (i) => i.rolEnMinisterio === "SERVIDOR_EQUIPO"
  );

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-[#E7E5E0] bg-white p-5 dark:border-[#2E3331] dark:bg-[#1E2120]">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-[#18181B] dark:text-[#F4F4F5]">
              {ministerio.nombre}
            </h2>
            {ministerio.descripcion ? (
              <p className="mt-1 text-sm text-[#57534E] dark:text-stone-300">
                {ministerio.descripcion}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {ministerio.esSensible ? (
              <span className="rounded-full bg-brand-amber px-3 py-1 text-xs font-bold text-white">
                Ministerio Sensible
              </span>
            ) : (
              <span className="rounded-full bg-brand-teal/20 px-3 py-1 text-xs font-bold text-brand-petrol dark:text-brand-teal">
                Área de Apoyo
              </span>
            )}
            <span className="rounded-full bg-[#F9F7F3] px-3 py-1 text-xs font-bold text-[#18181B] dark:bg-[#141615] dark:text-[#F4F4F5]">
              {ministerio.integrantesActivos.length} integrante(s)
            </span>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <DropZoneRol
            ministerioId={ministerio.id}
            rol="TITULAR_LIDER"
            titulo="★ Titular / Líder"
            subtitulo="Requiere Miembro Bautizado o Líder Activo"
            integrantes={titulares}
            mapaPersonas={mapaPersonas}
            quitandoKey={quitandoKey}
            onQuitar={onQuitar}
            ministerio={ministerio}
          />

          <DropZoneRol
            ministerioId={ministerio.id}
            rol="SERVIDOR_EQUIPO"
            titulo="🤝 Servidores de Equipo"
            subtitulo={
              ministerio.esSensible
                ? "Ministerio Sensible: solo Miembro Bautizado o Líder"
                : "Admite excepción Admin para Asistente / Discipulado"
            }
            integrantes={servidores}
            mapaPersonas={mapaPersonas}
            quitandoKey={quitandoKey}
            onQuitar={onQuitar}
            ministerio={ministerio}
          />
        </div>
      </div>

      <div className="mt-4 pt-2">
        <button
          type="button"
          onClick={() => onSumarClick(ministerio.id)}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-brand-petrol bg-white px-4 text-base font-bold text-brand-petrol transition hover:bg-brand-petrol/5 dark:border-brand-teal dark:bg-[#141615] dark:text-brand-teal"
        >
          <span aria-hidden="true">✚</span>
          <span>Sumar integrante a {ministerio.nombre}</span>
        </button>
      </div>
    </article>
  );
}
