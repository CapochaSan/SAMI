"use client";

import {
  ArrowUpRight,
  Columns3,
  Star,
  UserPlus
} from "lucide-react";
import Link from "next/link";
import { OdometerNumber } from "../../components/ui/OdometerNumber";
import {
  MinisterioWebItemDto,
  PersonaListaItemDto
} from "../../shared/contracts";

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
  const iniciales = ministerio.nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0] ?? "")
    .join("")
    .toUpperCase();

  const nombresEncargados = encargados
    .map((t) => mapaPersonas.get(t.personaId)?.nombreCompleto ?? "Encargado")
    .slice(0, 2);
  const esSoloLectura = ministerio.nivelAccesoUsuario === "SOLO_LECTURA";
  const equipoServidor = siervos.length;
  const ratio =
    equipoServidor > 0 && asistentes.length > 0
      ? Math.round((asistentes.length / equipoServidor) * 10) / 10
      : null;

  return (
    <article className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac transition hover:border-[#D3CEC3] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:hover:border-[#3A3E3C]">
      <div className="h-1.5 w-full" style={{ backgroundColor: acento }} />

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
            <p className="mt-3 hidden line-clamp-2 text-[13.5px] leading-snug text-[#6E6B63] sm:block dark:text-[#9E9B93]">
              {ministerio.descripcion}
            </p>
          ) : null}

          {/* 2 Contadores unificados estilo SAAC: Siervos (+ Encargados) y Asistentes (escritorio) */}
          <div className="mt-4 hidden grid-cols-2 gap-2 rounded-xl bg-[#F7F5F0] p-2.5 text-center sm:grid dark:bg-[#242725]">
            <div className="border-r border-[#E6E3DC] pr-2 dark:border-[#2B2E2C]">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Siervos
              </p>
              <p className="mt-0.5 text-[18px] font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                <OdometerNumber value={siervos.length} />
              </p>
              <p className="text-[11px] font-medium tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                {encargados.length}{" "}
                {encargados.length === 1 ? "encargado" : "encargados"}
              </p>
            </div>
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Asistentes
              </p>
              <p className="mt-0.5 text-[18px] font-bold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                <OdometerNumber value={asistentes.length} />
              </p>
              <p className="text-[11px] font-medium text-[#78746C] dark:text-[#9E9B93]">
                Participantes
              </p>
            </div>
          </div>

          {/* Resumen de Encargados + Ratio de cobertura */}
          <div className="mt-3 hidden space-y-1 text-[13px] text-[#6E6B63] sm:block dark:text-[#9E9B93]">
            <p className="flex items-center gap-1.5 truncate">
              <Star
                className="h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                aria-hidden="true"
              />
              {nombresEncargados.length > 0 ? (
                <span className="truncate">
                  <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {nombresEncargados.join(", ")}
                  </strong>
                  {encargados.length > 2
                    ? ` +${encargados.length - 2} más`
                    : ""}
                </span>
              ) : (
                <span className="italic">Sin encargado designado</span>
              )}
            </p>
            {ratio !== null ? (
              <p className="text-[12px] tabular-nums text-[#78746C] dark:text-[#9E9B93]">
                Cobertura: 1 siervo cada{" "}
                <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">
                  {ratio}
                </strong>{" "}
                asistentes
              </p>
            ) : null}
          </div>
        </div>

        {/* Acciones claras (escritorio; en móvil la tarjeta es tocable + botón + Sumar) */}
        <div className="mt-4 hidden flex-wrap gap-2 border-t border-[#EFECE6] pt-3.5 sm:flex dark:border-[#2B2E2C]">
          <Link
            href={`/ministerios/${ministerio.id}`}
            style={{ backgroundColor: acento }}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-white transition hover:opacity-90"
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
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3 text-[13px] font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E312F]"
              >
                <UserPlus
                  className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]"
                  aria-hidden="true"
                />
                <span>Sumar</span>
              </button>

              <button
                type="button"
                onClick={() => onOrganizarClick(ministerio.id)}
                title="Abrir en el organizador de equipos"
                className="hidden min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3 text-[13px] font-semibold text-[#57534E] transition hover:bg-[#F7F5F0] hover:text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC] dark:hover:bg-[#242725] lg:inline-flex"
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
