"use client";

import {
  ArrowUpRight,
  Columns3,
  Star,
  UserPlus
} from "lucide-react";
import Link from "next/link";
import {
  MinisterioWebItemDto,
  PersonaListaItemDto
} from "../../shared/contracts";
import { obtenerInicialesMinisterio } from "./iniciales-ministerio";

export interface MinisterioResumenCardProps {
  ministerio: MinisterioWebItemDto;
  mapaPersonas: Map<string, PersonaListaItemDto>;
  onSumarClick: (ministerioId: string) => void;
  onOrganizarClick: (ministerioId: string) => void;
}

export function MinisterioResumenCard({
  ministerio,
  mapaPersonas,
  onSumarClick,
  onOrganizarClick
}: MinisterioResumenCardProps) {
  const encargados = ministerio.integrantesActivos.filter(
    (i) => i.rolEnMinisterio === "TITULAR_LIDER" || i.esEncargado
  );
  const siervos = ministerio.integrantesActivos.filter(
    (i) => i.rolEnMinisterio !== "ASISTENTE_MINISTERIO"
  );
  const asistentes = ministerio.integrantesActivos.filter(
    (i) => i.rolEnMinisterio === "ASISTENTE_MINISTERIO"
  );

  const acento = ministerio.colorAcento || "#005A70";
  const iniciales = obtenerInicialesMinisterio(ministerio.nombre);

  const nombresEncargados = encargados
    .map((t) => mapaPersonas.get(t.personaId)?.nombreCompleto ?? "Encargado")
    .slice(0, 2);
  const esSoloLectura = ministerio.nivelAccesoUsuario === "SOLO_LECTURA";

  return (
    <article className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac transition hover:border-[#D3CEC3] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:hover:border-[#3A3E3C]">
      <div className="h-1 w-full" style={{ backgroundColor: acento }} />

      <div className="flex flex-1 flex-col justify-between p-3.5 sm:p-5">
        <div>
          {/* Cabecera compacta: logo + título + badge + botón "+ Sumar" en móvil */}
          <div className="flex items-center justify-between gap-2.5 sm:items-start">
            <div className="flex min-w-0 items-center gap-3">
              {ministerio.logoUrl ? (
                <img
                  src={ministerio.logoUrl}
                  alt={`Logo del ministerio ${ministerio.nombre}`}
                  loading="lazy"
                  decoding="async"
                  className="h-11 w-11 shrink-0 rounded-xl border border-[#E6E3DC] object-cover dark:border-[#2B2E2C]"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                  style={{ backgroundColor: acento }}
                >
                  {iniciales || "MN"}
                </div>
              )}

              <div className="min-w-0">
                <Link
                  href={`/ministerios/${ministerio.id}`}
                  className="inline-flex max-w-full items-center gap-1 text-[16px] font-semibold text-[#1C1B18] transition hover:text-[#005A70] dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                >
                  <span className="truncate">{ministerio.nombre}</span>
                  <ArrowUpRight
                    className="h-4 w-4 shrink-0 opacity-60"
                    aria-hidden="true"
                  />
                </Link>
                {esSoloLectura ? (
                  <div className="mt-0.5 flex flex-wrap items-center gap-1">
                    <span className="inline-block rounded-full bg-[#FEF3E6] px-2 py-0.5 text-[11px] font-semibold text-[#B45309] dark:bg-amber-950/50 dark:text-amber-200">
                      Solo vista
                    </span>
                  </div>
                ) : null}
                <p className="mt-0.5 text-xs font-medium tabular-nums text-[#6E6B63] sm:hidden dark:text-[#9E9B93]">
                  {siervos.length} {siervos.length === 1 ? "siervo" : "siervos"} ·{" "}
                  {asistentes.length}{" "}
                  {asistentes.length === 1 ? "asistente" : "asistentes"}
                </p>
              </div>
            </div>

            {!esSoloLectura ? (
              <button
                type="button"
                onClick={() => onSumarClick(ministerio.id)}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-[#F5F3EE] px-2.5 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] sm:hidden dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <UserPlus
                  className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]"
                  aria-hidden="true"
                />
                <span>+ Sumar</span>
              </button>
            ) : null}
          </div>

          {ministerio.descripcion ? (
            <p className="mt-2.5 hidden line-clamp-2 text-[13px] leading-snug text-[#6E6B63] sm:block dark:text-[#9E9B93]">
              {ministerio.descripcion}
            </p>
          ) : null}

          {/* Línea horizontal compacta de métricas */}
          <p className="mt-2.5 hidden text-[13px] font-medium tabular-nums text-[#57534E] sm:block dark:text-[#C8C4BC]">
            {siervos.length} {siervos.length === 1 ? "siervo" : "siervos"} ·{" "}
            {asistentes.length}{" "}
            {asistentes.length === 1 ? "asistente" : "asistentes"} ·{" "}
            {encargados.length} enc.
          </p>

          {/* Encargados designados en 1 línea compacta */}
          {nombresEncargados.length > 0 ? (
            <p className="mt-1 hidden items-center gap-1.5 truncate text-[12.5px] text-[#6E6B63] sm:flex dark:text-[#9E9B93]">
              <Star
                className="h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                aria-hidden="true"
              />
              <span className="truncate">
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {nombresEncargados.join(", ")}
                </strong>
                {encargados.length > 2
                  ? ` +${encargados.length - 2} más`
                  : ""}
              </span>
            </p>
          ) : null}
        </div>

        {/* Acciones claras (escritorio; en móvil la tarjeta es tocable + botón + Sumar) */}
        <div className="mt-3.5 hidden flex-wrap items-center gap-1.5 border-t border-[#EFECE6] pt-3 sm:flex dark:border-[#2B2E2C]">
          <Link
            href={`/ministerios/${ministerio.id}`}
            className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-[13px] font-semibold text-white transition hover:bg-[#004657]"
          >
            <span>Abrir portal</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>

          {!esSoloLectura ? (
            <>
              <button
                type="button"
                onClick={() => onSumarClick(ministerio.id)}
                title="Sumar varios integrantes filtrando por edad o sexo"
                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl px-2.5 text-[12.5px] font-semibold text-[#57534E] transition hover:bg-[#F5F3EE] hover:text-[#1C1B18] dark:text-[#C8C4BC] dark:hover:bg-[#242725] dark:hover:text-[#F3F2EE]"
              >
                <UserPlus
                  className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]"
                  aria-hidden="true"
                />
                <span>+ Sumar</span>
              </button>

              <button
                type="button"
                onClick={() => onOrganizarClick(ministerio.id)}
                title="Abrir en el organizador de equipos"
                className="hidden min-h-[38px] items-center justify-center gap-1 rounded-xl px-2.5 text-[12.5px] font-semibold text-[#57534E] transition hover:bg-[#F5F3EE] hover:text-[#1C1B18] dark:text-[#C8C4BC] dark:hover:bg-[#242725] dark:hover:text-[#F3F2EE] lg:inline-flex"
              >
                <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Organizar</span>
              </button>
            </>
          ) : null}
        </div>
      </div>
    </article>
  );
}
