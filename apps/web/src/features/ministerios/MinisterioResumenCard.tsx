"use client";

import { ArrowUpRight, Star } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MinisterioWebItemDto,
  PersonaListaItemDto
} from "../../shared/contracts";
import { obtenerInicialesMinisterio } from "./iniciales-ministerio";

export interface MinisterioResumenCardProps {
  ministerio: MinisterioWebItemDto;
  mapaPersonas: Map<string, PersonaListaItemDto>;
  seleccionado: boolean;
  onSeleccionarClick: (ministerioId: string) => void;
}

export function MinisterioResumenCard({
  ministerio,
  mapaPersonas,
  seleccionado,
  onSeleccionarClick
}: MinisterioResumenCardProps) {
  const router = useRouter();
  const encargados = ministerio.integrantesActivos.filter(
    (i) => i.esEncargado || i.rolEnMinisterio === "TITULAR_LIDER"
  );
  const siervos = ministerio.integrantesActivos.filter(
    (i) =>
      i.rolEnMinisterio === "TITULAR_LIDER" ||
      i.rolEnMinisterio === "SERVIDOR_COLABORADOR"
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
    <article
      role="button"
      tabIndex={0}
      aria-pressed={seleccionado}
      onClick={() => onSeleccionarClick(ministerio.id)}
      onDoubleClick={() => router.push(`/ministerios/${ministerio.id}`)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSeleccionarClick(ministerio.id);
        }
      }}
      className={`flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border transition focus:outline-none ${
        seleccionado
          ? "border-[#005A70] bg-[#E6F2F4]/35 ring-2 ring-[#005A70]/20 dark:border-[#67C6D4] dark:bg-[#005A70]/15 dark:ring-[#67C6D4]/20"
          : "border-[#E6E3DC] bg-white shadow-saac hover:border-[#D3CEC3] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:hover:border-[#3A3E3C]"
      }`}
    >
      <div className="h-1 w-full" style={{ backgroundColor: acento }} />

      <div className="flex flex-1 flex-col justify-between p-3.5 sm:p-5">
        <div>
          {/* Cabecera limpia: logo + título con enlace directo ↗ */}
          <div className="flex items-center gap-3">
            {ministerio.logoUrl ? (
              <img
                src={ministerio.logoUrl}
                alt={`Logo ${ministerio.nombre}`}
                className="h-11 w-11 shrink-0 rounded-xl border border-[#EFECE6] bg-white object-cover dark:border-[#2B2E2C] dark:bg-[#242725]"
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

            <div className="min-w-0 flex-1">
              <Link
                href={`/ministerios/${ministerio.id}`}
                onClick={(e) => e.stopPropagation()}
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
            </div>
          </div>

          {ministerio.descripcion ? (
            <p className="mt-2.5 line-clamp-2 text-[13px] leading-snug text-[#6E6B63] dark:text-[#9E9B93]">
              {ministerio.descripcion}
            </p>
          ) : null}

          {/* Línea horizontal compacta de métricas */}
          <p className="mt-2.5 text-[13px] font-medium tabular-nums text-[#57534E] dark:text-[#C8C4BC]">
            {siervos.length} {siervos.length === 1 ? "siervo" : "siervos"} ·{" "}
            {asistentes.length}{" "}
            {asistentes.length === 1 ? "asistente" : "asistentes"} ·{" "}
            {encargados.length} enc.
          </p>

          {/* Encargados designados en 1 línea compacta */}
          {nombresEncargados.length > 0 ? (
            <p className="mt-1 flex items-center gap-1.5 truncate text-[12.5px] text-[#6E6B63] dark:text-[#9E9B93]">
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
      </div>
    </article>
  );
}
