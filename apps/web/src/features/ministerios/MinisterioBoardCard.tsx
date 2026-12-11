"use client";

import { useDroppable } from "@dnd-kit/core";
import {
  ArrowUpRight,
  ShieldAlert,
  Star,
  UserCheck,
  UserPlus,
  Users,
  X
} from "lucide-react";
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
      className={`rounded-xl border border-dashed p-3 transition ${
        isOver
          ? "border-[#005A70] bg-[#E6F2F4]/60 dark:border-[#67C6D4] dark:bg-[#005A70]/25"
          : "border-[#E6E3DC] bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#141514]"
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {rol === "TITULAR_LIDER" ? (
            <Star
              className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]"
              aria-hidden="true"
            />
          ) : rol === "SERVIDOR_COLABORADOR" ? (
            <Users className="h-3.5 w-3.5 text-[#78746C]" aria-hidden="true" />
          ) : (
            <UserCheck
              className="h-3.5 w-3.5 text-[#78746C]"
              aria-hidden="true"
            />
          )}
          <span className="text-[13px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            {titulo}
          </span>
        </div>
        <span className="rounded-full bg-white px-2 py-0.5 text-[11.5px] font-semibold tabular-nums text-[#6E6B63] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
          {integrantes.length}
        </span>
      </div>

      <p className="mb-2 text-[12px] text-[#78746C] dark:text-[#9E9B93]">
        {subtitulo}
      </p>

      {integrantes.length === 0 ? (
        <p className="py-2 text-center text-[13px] text-[#78746C] dark:text-[#9E9B93]">
          {isOver ? "Soltá aquí para asignar" : "Soltá una persona aquí"}
        </p>
      ) : (
        <ul className="space-y-1.5">
          {integrantes.map((int) => {
            const persona = mapaPersonas.get(int.personaId);
            const nombreMostrar = persona?.nombreCompleto ?? int.personaId;
            const key = `${ministerioId}:${int.personaId}`;
            const estaQuitando = quitandoKey === key;

            return (
              <li
                key={key}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E6E3DC] bg-white px-3 py-2 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/personas/${int.personaId}`}
                    className="block truncate text-[14px] font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                  >
                    {nombreMostrar}
                  </Link>
                  {int.esExcepcionAutorizada ? (
                    <span className="mt-0.5 inline-block rounded-full bg-[#FEF3E6] px-2 py-0.5 text-[11px] font-semibold text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300">
                      Excepción autorizada
                    </span>
                  ) : null}
                </div>

                <button
                  type="button"
                  disabled={estaQuitando}
                  onClick={() => onQuitar(ministerio, int.personaId, nombreMostrar)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#F5F3EE] px-2.5 text-[12px] font-medium text-[#6E6B63] transition hover:bg-[#FDECEC] hover:text-[#B91C1C] disabled:opacity-50 dark:bg-[#242725] dark:text-[#9E9B93] dark:hover:bg-red-950/50 dark:hover:text-red-300"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{estaQuitando ? "..." : "Quitar"}</span>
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
    (i) => i.rolEnMinisterio === "SERVIDOR_COLABORADOR"
  );
  const asistentes = ministerio.integrantesActivos.filter(
    (i) => i.rolEnMinisterio === "ASISTENTE_MINISTERIO"
  );

  return (
    <article className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
      <div
        className={`h-1 w-full ${
          ministerio.esSensible ? "bg-[#B45309]/70" : "bg-[#005A70]"
        }`}
      />

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <Link
                href={`/ministerios/${ministerio.id}`}
                className="inline-flex items-center gap-1.5 text-[16px] font-semibold text-[#1C1B18] transition hover:text-[#005A70] dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
              >
                <span>{ministerio.nombre}</span>
                <ArrowUpRight className="h-4 w-4 opacity-70" aria-hidden="true" />
              </Link>
              <p className="mt-0.5 text-[12.5px] tabular-nums text-[#78746C] dark:text-[#9E9B93]">
                {titulares.length} titular(es) · {servidores.length} servidor(es) ·{" "}
                {asistentes.length} asistente(s)
              </p>
            </div>

            {ministerio.esSensible ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FDECEC] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#B91C1C] dark:bg-red-950/60 dark:text-red-300">
                <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                <span>Sensible</span>
              </span>
            ) : (
              <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#67C6D4]">
                Área de Apoyo
              </span>
            )}
          </div>

          <div className="mt-4 space-y-2.5">
            <DropZoneRol
              ministerioId={ministerio.id}
              rol="TITULAR_LIDER"
              titulo="Titulares / Líderes"
              subtitulo="Múltiples titulares · Requiere Miembro Bautizado o Líder Activo"
              integrantes={titulares}
              mapaPersonas={mapaPersonas}
              quitandoKey={quitandoKey}
              onQuitar={onQuitar}
              ministerio={ministerio}
            />

            <DropZoneRol
              ministerioId={ministerio.id}
              rol="SERVIDOR_COLABORADOR"
              titulo="Servidores / Colaboradores"
              subtitulo={
                ministerio.esSensible
                  ? "Solo Miembro Bautizado o Líder Activo"
                  : "Admite excepción Admin para Asistente / Discipulado"
              }
              integrantes={servidores}
              mapaPersonas={mapaPersonas}
              quitandoKey={quitandoKey}
              onQuitar={onQuitar}
              ministerio={ministerio}
            />

            <DropZoneRol
              ministerioId={ministerio.id}
              rol="ASISTENTE_MINISTERIO"
              titulo="Asistentes del Ministerio"
              subtitulo="No requiere bautismo (cualquier persona activa)"
              integrantes={asistentes}
              mapaPersonas={mapaPersonas}
              quitandoKey={quitandoKey}
              onQuitar={onQuitar}
              ministerio={ministerio}
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 pt-2">
          <button
            type="button"
            onClick={() => onSumarClick(ministerio.id)}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3 text-[13px] font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E312F]"
          >
            <UserPlus
              className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
              aria-hidden="true"
            />
            <span>Sumar varios</span>
          </button>

          <Link
            href={`/ministerios/${ministerio.id}`}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3 text-[13px] font-semibold text-[#005A70] transition hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#67C6D4] dark:hover:bg-[#242725]"
          >
            <span>Abrir portal</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
