"use client";

import { ArrowUpRight, UserCheck } from "lucide-react";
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

  const metricasPartes: string[] = [];
  if (siervos.length > 0) {
    metricasPartes.push(
      `${siervos.length} ${siervos.length === 1 ? "siervo" : "siervos"}`
    );
  }
  if (asistentes.length > 0) {
    metricasPartes.push(
      `${asistentes.length} ${asistentes.length === 1 ? "asist." : "asist."}`
    );
  }
  if (encargados.length > 0) {
    metricasPartes.push(`${encargados.length} enc.`);
  }
  const textoMetricas =
    metricasPartes.length > 0
      ? metricasPartes.join(" · ")
      : "Sin integrantes asignados";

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
      className={`group flex h-full cursor-pointer flex-col justify-between rounded-2xl border p-4 transition-all focus:outline-none sm:p-5 ${
        seleccionado
          ? "border-[#005A70] bg-[#E6F2F4]/35 ring-2 ring-[#005A70]/20 dark:border-[#67C6D4] dark:bg-[#005A70]/15 dark:ring-[#67C6D4]/20"
          : "border-[#E6E3DC]/90 bg-white hover:border-[#CBC5B9] hover:shadow-sm dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:hover:border-[#3D423F]"
      }`}
    >
      <div>
        {/* Cabecera limpia sin barra superior de color */}
        <div className="flex items-start gap-3">
          {ministerio.logoUrl ? (
            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#242725]">
              <img
                src={ministerio.logoUrl}
                alt={`Logo ${ministerio.nombre}`}
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-sm font-semibold"
              style={{
                backgroundColor: `${acento}1F`,
                borderColor: `${acento}40`,
                color: acento
              }}
            >
              {iniciales || "MN"}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <Link
                href={`/ministerios/${ministerio.id}`}
                onClick={(e) => e.stopPropagation()}
                className="line-clamp-2 text-[15px] font-semibold leading-snug text-[#1C1B18] transition group-hover:text-[#005A70] sm:text-base dark:text-[#F3F2EE] dark:group-hover:text-[#67C6D4]"
              >
                {ministerio.nombre}
              </Link>
              <Link
                href={`/ministerios/${ministerio.id}`}
                onClick={(e) => e.stopPropagation()}
                aria-label={`Abrir ${ministerio.nombre}`}
                className="mt-0.5 shrink-0 text-[#8A857C] transition group-hover:translate-x-0.5 group-hover:text-[#1C1B18] dark:text-[#8E8B84] dark:group-hover:text-[#F3F2EE]"
              >
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            {esSoloLectura ? (
              <span className="mt-1 inline-block rounded-full bg-[#FEF3E6] px-2 py-0.5 text-[11px] font-semibold text-[#B45309] dark:bg-amber-950/50 dark:text-amber-200">
                Solo vista
              </span>
            ) : null}
          </div>
        </div>

        {ministerio.descripcion ? (
          <p className="mt-2.5 line-clamp-2 text-sm leading-snug text-[#6E6B63] dark:text-[#9E9B93]">
            {ministerio.descripcion}
          </p>
        ) : (
          <div className="mt-2.5" aria-hidden="true" />
        )}
      </div>

      {/* Pie simétrico */}
      <footer className="mt-4 flex flex-col gap-1.5 border-t border-[#EFECE6] pt-3 dark:border-[#2B2E2C]">
        <div className="flex items-center gap-2 text-xs font-medium tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: acento }}
            aria-hidden="true"
          />
          <span className="truncate">{textoMetricas}</span>
        </div>

        <p
          className={`flex items-center gap-1.5 truncate text-xs ${
            nombresEncargados.length > 0
              ? "text-[#4E4B45] dark:text-[#C8C4BC]"
              : "text-[#9A958C] dark:text-[#6E6B63]"
          }`}
        >
          <UserCheck className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
          <span className="truncate">
            {nombresEncargados.length > 0
              ? `${nombresEncargados.join(", ")}${encargados.length > 2 ? ` +${encargados.length - 2}` : ""}`
              : "Sin líder asignado"}
          </span>
        </p>
      </footer>
    </article>
  );
}
