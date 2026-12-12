"use client";

import {
  ArrowUpRight,
  Columns3,
  ShieldAlert,
  Star,
  UserPlus
} from "lucide-react";
import Link from "next/link";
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
  const titulares = ministerio.integrantesActivos.filter(
    (i) => i.rolEnMinisterio === "TITULAR_LIDER"
  );
  const servidores = ministerio.integrantesActivos.filter(
    (i) => i.rolEnMinisterio === "SERVIDOR_COLABORADOR"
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

  const nombresTitulares = titulares
    .map((t) => mapaPersonas.get(t.personaId)?.nombreCompleto ?? "Titular")
    .slice(0, 2);
  const esSoloLectura = ministerio.nivelAccesoUsuario === "SOLO_LECTURA";
  const equipoServidor = titulares.length + servidores.length;
  const ratio =
    equipoServidor > 0 && asistentes.length > 0
      ? Math.round((asistentes.length / equipoServidor) * 10) / 10
      : null;

  return (
    <article className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac transition hover:border-[#D3CEC3] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:hover:border-[#3A3E3C]">
      <div className="h-1.5 w-full" style={{ backgroundColor: acento }} />

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          {/* Cabecera compacta: logo + título + badge */}
          <div className="flex items-start justify-between gap-2.5">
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
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                  {ministerio.esSensible ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FDECEC] px-2 py-0.5 text-[11px] font-semibold text-[#B91C1C] dark:bg-red-950/60 dark:text-red-300">
                      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                      <span>Sensible</span>
                    </span>
                  ) : (
                    <span className="inline-block rounded-full bg-[#E6F2F4] px-2 py-0.5 text-[11px] font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#67C6D4]">
                      Área de Apoyo
                    </span>
                  )}
                  {esSoloLectura ? (
                    <span className="inline-block rounded-full bg-[#FEF3E6] px-2 py-0.5 text-[11px] font-semibold text-[#B45309] dark:bg-amber-950/50 dark:text-amber-200">
                      Solo vista
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          {ministerio.descripcion ? (
            <p className="mt-3 line-clamp-2 text-[13.5px] leading-snug text-[#6E6B63] dark:text-[#9E9B93]">
              {ministerio.descripcion}
            </p>
          ) : null}

          {/* 3 Contadores compactos estilo SAAC */}
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-[#F7F5F0] p-2.5 text-center dark:bg-[#242725]">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Titulares
              </p>
              <p className="mt-0.5 text-[18px] font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                {titulares.length}
              </p>
            </div>
            <div className="border-x border-[#E6E3DC] dark:border-[#2B2E2C]">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Colab.
              </p>
              <p className="mt-0.5 text-[18px] font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                {servidores.length}
              </p>
            </div>
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Asistentes
              </p>
              <p className="mt-0.5 text-[18px] font-bold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                {asistentes.length}
              </p>
            </div>
          </div>

          {/* Resumen de Titulares + Ratio de cobertura */}
          <div className="mt-3 space-y-1 text-[13px] text-[#6E6B63] dark:text-[#9E9B93]">
            <p className="flex items-center gap-1.5 truncate">
              <Star
                className="h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                aria-hidden="true"
              />
              {nombresTitulares.length > 0 ? (
                <span className="truncate">
                  <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {nombresTitulares.join(", ")}
                  </strong>
                  {titulares.length > 2
                    ? ` +${titulares.length - 2} más`
                    : ""}
                </span>
              ) : (
                <span className="italic">Sin titular asignado</span>
              )}
            </p>
            {ratio !== null ? (
              <p className="text-[12px] tabular-nums text-[#78746C] dark:text-[#9E9B93]">
                Cobertura: 1 líder/colab. cada{" "}
                <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">
                  {ratio}
                </strong>{" "}
                asistentes
              </p>
            ) : null}
          </div>
        </div>

        {/* Acciones claras */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-[#EFECE6] pt-3.5 dark:border-[#2B2E2C]">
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
