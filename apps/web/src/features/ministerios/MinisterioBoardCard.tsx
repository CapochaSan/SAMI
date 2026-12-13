"use client";

import { useDroppable } from "@dnd-kit/core";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Search,
  Star,
  UserCheck,
  UserPlus,
  Users,
  X
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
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
  onToggleEncargado?: (
    ministerio: MinisterioWebItemDto,
    personaId: string,
    esEncargado: boolean
  ) => void;
  ministerio: MinisterioWebItemDto;
  defaultOpen?: boolean;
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
  onToggleEncargado,
  ministerio,
  defaultOpen = true
}: DropZoneProps) {
  const [abierto, setAbierto] = useState(defaultOpen);
  const [filtroLocal, setFiltroLocal] = useState("");

  const droppableId = `drop:${ministerioId}:${rol}`;
  const { setNodeRef, isOver } = useDroppable({
    id: droppableId,
    data: { ministerioId, rol }
  });

  const q = filtroLocal.trim().toLowerCase();
  const filtrados = q
    ? integrantes.filter((int) => {
        const nombre = (
          mapaPersonas.get(int.personaId)?.nombreCompleto ?? int.personaId
        ).toLowerCase();
        return nombre.includes(q);
      })
    : integrantes;

  return (
    <div
      ref={setNodeRef}
      className={`rounded-xl border border-dashed p-3 transition ${
        isOver
          ? "border-[#005A70] bg-[#E6F2F4]/70 dark:border-[#67C6D4] dark:bg-[#005A70]/25"
          : "border-[#E6E3DC] bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#141514]"
      }`}
    >
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {abierto ? (
            <ChevronDown
              className="h-3.5 w-3.5 shrink-0 text-[#78746C]"
              aria-hidden="true"
            />
          ) : (
            <ChevronRight
              className="h-3.5 w-3.5 shrink-0 text-[#78746C]"
              aria-hidden="true"
            />
          )}
          {rol === "TITULAR_LIDER" ? (
            <Star
              className="h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
              aria-hidden="true"
            />
          ) : rol === "SERVIDOR_COLABORADOR" ? (
            <Users
              className="h-3.5 w-3.5 shrink-0 text-[#78746C]"
              aria-hidden="true"
            />
          ) : (
            <UserCheck
              className="h-3.5 w-3.5 shrink-0 text-[#78746C]"
              aria-hidden="true"
            />
          )}
          <span className="truncate text-[13px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            {titulo}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isOver ? (
            <span className="rounded-full bg-[#005A70] px-2 py-0.5 text-[10.5px] font-semibold text-white">
              Soltar aquí
            </span>
          ) : null}
          <span className="rounded-full bg-white px-2 py-0.5 text-[11.5px] font-semibold tabular-nums text-[#6E6B63] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
            {integrantes.length}
          </span>
        </div>
      </button>

      {abierto ? (
        <div className="mt-2">
          <p className="mb-2 text-[11.5px] text-[#78746C] dark:text-[#9E9B93]">
            {subtitulo}
          </p>

          {integrantes.length > 5 ? (
            <div className="relative mb-2">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78746C]"
              />
              <input
                type="text"
                value={filtroLocal}
                onChange={(e) => setFiltroLocal(e.target.value)}
                placeholder={`Filtrar en ${titulo.toLowerCase()}...`}
                className="h-8 w-full rounded-lg border border-[#E6E3DC] bg-white pl-8 pr-2.5 text-xs text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              />
            </div>
          ) : null}

          {filtrados.length === 0 ? (
            <p className="py-2 text-center text-[12.5px] text-[#78746C] dark:text-[#9E9B93]">
              {isOver
                ? "Soltá aquí para asignar"
                : q
                  ? "Sin coincidencias en este nivel"
                  : "Soltá una persona aquí"}
            </p>
          ) : (
            <ul className="max-h-[210px] space-y-1.5 overflow-y-auto pr-0.5">
              {filtrados.map((int) => {
                const persona = mapaPersonas.get(int.personaId);
                const nombreMostrar = persona?.nombreCompleto ?? int.personaId;
                const key = `${ministerioId}:${int.personaId}`;
                const estaQuitando = quitandoKey === key;
                const esEncargado =
                  int.rolEnMinisterio === "TITULAR_LIDER" ||
                  Boolean(int.esEncargado);
                const esSiervo =
                  int.rolEnMinisterio !== "ASISTENTE_MINISTERIO";

                return (
                  <li
                    key={key}
                    className={`flex items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 dark:bg-[#1C1E1D] ${
                      esEncargado
                        ? "border-[#B7DDE3] border-l-[3px] border-l-[#005A70] dark:border-[#1E4B55] dark:border-l-[#67C6D4]"
                        : "border-[#E6E3DC] dark:border-[#2B2E2C]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`/personas/${int.personaId}`}
                          className="truncate text-[13.5px] font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                        >
                          {nombreMostrar}
                        </Link>
                        {esEncargado ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[#B7DDE3] bg-[#E6F2F4] px-2 py-0.5 text-[10.5px] font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                            <Star
                              className="h-2.5 w-2.5 fill-current"
                              aria-hidden="true"
                            />
                            <span>Encargado</span>
                          </span>
                        ) : null}
                      </div>
                      {int.esExcepcionAutorizada ? (
                        <span className="mt-0.5 inline-block rounded-full bg-[#FEF3E6] px-2 py-0.5 text-[10.5px] font-semibold text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300">
                          Excepción autorizada
                        </span>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {esSiervo && onToggleEncargado ? (
                        <button
                          type="button"
                          title={
                            esEncargado
                              ? "Quitar marca de Encargado"
                              : "Designar como Encargado"
                          }
                          aria-label={
                            esEncargado
                              ? `Quitar Encargado a ${nombreMostrar}`
                              : `Marcar a ${nombreMostrar} como Encargado`
                          }
                          onClick={() =>
                            onToggleEncargado(
                              ministerio,
                              int.personaId,
                              !esEncargado
                            )
                          }
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition ${
                            esEncargado
                              ? "bg-[#E6F2F4] text-[#005A70] hover:bg-[#D5E9ED] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                              : "bg-[#F5F3EE] text-[#78746C] hover:text-[#005A70] dark:bg-[#242725] dark:text-[#9E9B93]"
                          }`}
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${esEncargado ? "fill-current" : ""}`}
                            aria-hidden="true"
                          />
                        </button>
                      ) : null}

                      <button
                        type="button"
                        disabled={estaQuitando}
                        onClick={() =>
                          onQuitar(ministerio, int.personaId, nombreMostrar)
                        }
                        className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#F5F3EE] px-2 text-[11.5px] font-medium text-[#6E6B63] transition hover:bg-[#FDECEC] hover:text-[#B91C1C] disabled:opacity-50 dark:bg-[#242725] dark:text-[#9E9B93] dark:hover:bg-red-950/50 dark:hover:text-red-300"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                        <span>{estaQuitando ? "..." : "Quitar"}</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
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
  onToggleEncargado?: (
    ministerio: MinisterioWebItemDto,
    personaId: string,
    esEncargado: boolean
  ) => void;
  onSumarClick: (ministerioId: string) => void;
}

export function MinisterioBoardCard({
  ministerio,
  mapaPersonas,
  quitandoKey,
  onQuitar,
  onToggleEncargado,
  onSumarClick
}: MinisterioBoardCardProps) {
  const siervos = ministerio.integrantesActivos
    .filter((i) => i.rolEnMinisterio !== "ASISTENTE_MINISTERIO")
    .sort((a, b) => {
      const aEnc = a.rolEnMinisterio === "TITULAR_LIDER" || Boolean(a.esEncargado);
      const bEnc = b.rolEnMinisterio === "TITULAR_LIDER" || Boolean(b.esEncargado);
      if (aEnc !== bEnc) return aEnc ? -1 : 1;
      const nomA = mapaPersonas.get(a.personaId)?.nombreCompleto ?? a.personaId;
      const nomB = mapaPersonas.get(b.personaId)?.nombreCompleto ?? b.personaId;
      return nomA.localeCompare(nomB, "es");
    });
  const totalEncargados = siervos.filter(
    (i) => i.rolEnMinisterio === "TITULAR_LIDER" || Boolean(i.esEncargado)
  ).length;
  const asistentes = ministerio.integrantesActivos.filter(
    (i) => i.rolEnMinisterio === "ASISTENTE_MINISTERIO"
  );

  const acento = ministerio.colorAcento || "#005A70";
  const inicialesMinisterio = ministerio.nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0] ?? "")
    .join("")
    .toUpperCase();

  return (
    <article className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
      <div className="h-1.5 w-full" style={{ backgroundColor: acento }} />

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              {ministerio.logoUrl ? (
                <img
                  src={ministerio.logoUrl}
                  alt={`Logo del ministerio ${ministerio.nombre}`}
                  loading="lazy"
                  decoding="async"
                  className="h-10 w-10 shrink-0 rounded-xl border border-[#E6E3DC] object-cover dark:border-[#2B2E2C]"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                  style={{ backgroundColor: acento }}
                >
                  {inicialesMinisterio || "MN"}
                </div>
              )}

              <div className="min-w-0">
                <Link
                  href={`/ministerios/${ministerio.id}`}
                  className="inline-flex items-center gap-1.5 text-[16px] font-semibold text-[#1C1B18] transition hover:text-[#005A70] dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                >
                  <span className="truncate">{ministerio.nombre}</span>
                  <ArrowUpRight
                    className="h-4 w-4 shrink-0 opacity-70"
                    aria-hidden="true"
                  />
                </Link>
                <p className="mt-0.5 text-[12.5px] tabular-nums text-[#78746C] dark:text-[#9E9B93]">
                  {siervos.length} siervos ({totalEncargados} enc.) ·{" "}
                  {asistentes.length} asist.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            <DropZoneRol
              ministerioId={ministerio.id}
              rol="SERVIDOR_COLABORADOR"
              titulo="Siervos"
              subtitulo="Requiere Miembro Bautizado · Tocá ★ para marcar Encargado"
              integrantes={siervos}
              mapaPersonas={mapaPersonas}
              quitandoKey={quitandoKey}
              onQuitar={onQuitar}
              onToggleEncargado={onToggleEncargado}
              ministerio={ministerio}
              defaultOpen={true}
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
              defaultOpen={asistentes.length > 0 && asistentes.length <= 6}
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
