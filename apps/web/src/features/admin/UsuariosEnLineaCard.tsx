"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronRight, Radio } from "lucide-react";
import Link from "next/link";
import { samiWebApi } from "../../shared/api/sami-api";
import { useAuth } from "../auth/AuthContext";

function iniciales(nombre: string): string {
  const parts = nombre.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function UsuariosEnLineaCard({
  compact = false,
  variant = "auditoria"
}: {
  compact?: boolean;
  variant?: "dashboard" | "auditoria";
}) {
  const { usuario } = useAuth();
  const esSuperAdmin = usuario?.esSuperAdmin === true;

  const presenciaQuery = useQuery({
    queryKey: ["admin", "presencia-activos"],
    queryFn: () => samiWebApi.obtenerPresenciaActivos(),
    enabled: esSuperAdmin,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    staleTime: 15_000
  });

  if (!esSuperAdmin) {
    return null;
  }

  const data = presenciaQuery.data;
  const usuarios = data?.usuariosEnLinea ?? [];
  const cantidad = data?.cantidadEnLinea ?? 0;

  if (variant === "dashboard") {
    const visiblesMobile = 3;
    const visiblesDesktop = 4;
    const extraMobile = Math.max(0, usuarios.length - visiblesMobile);
    const extraDesktop = Math.max(0, usuarios.length - visiblesDesktop);
    const etiqueta = presenciaQuery.isLoading
      ? "Cargando..."
      : cantidad === 0
        ? "Sin otros en línea"
        : `${cantidad} en línea`;

    return (
      <Link
        href="/usuarios?tab=usuarios"
        aria-label={`Usuarios en línea: ${etiqueta}`}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border border-[#E6E3DC] bg-white px-3.5 py-2.5 transition hover:border-[#005A70]/40 hover:bg-[#FAF9F6] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:hover:border-[#67C6D4]/40 dark:hover:bg-[#232625]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
            <span
              className={`absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 ${
                cantidad > 0 ? "motion-safe:animate-ping" : "hidden"
              }`}
            />
            <span
              className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                cantidad > 0
                  ? "bg-emerald-500"
                  : "bg-[#B8B4AA] dark:bg-[#525653]"
              }`}
            />
          </span>
          <span className="truncate text-[14px] font-semibold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
            {etiqueta}
          </span>
          <span className="hidden truncate text-xs text-[#6E6B63] md:inline dark:text-[#9E9B93]">
            · SAMI / SAAC
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {usuarios.length > 0 ? (
            <div className="flex items-center -space-x-2" aria-hidden="true">
              {usuarios.slice(0, visiblesDesktop).map((u, idx) => (
                <span
                  key={u.usuarioId}
                  title={`${u.nombreCompleto} (${u.app})`}
                  className={`${idx >= visiblesMobile ? "hidden sm:inline-flex" : "inline-flex"} h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-white ring-2 ring-white dark:ring-[#1C1E1D] ${
                    u.app === "SAAC" ? "bg-[#2D6A4F]" : "bg-[#005A70]"
                  }`}
                >
                  {iniciales(u.nombreCompleto)}
                </span>
              ))}
              {extraMobile > 0 ? (
                <span className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-full bg-[#EFECE6] px-1.5 text-[10px] font-bold tabular-nums text-[#4E4B45] ring-2 ring-white sm:hidden dark:bg-[#2B2E2C] dark:text-[#D1CEC7] dark:ring-[#1C1E1D]">
                  +{extraMobile}
                </span>
              ) : null}
              {extraDesktop > 0 ? (
                <span className="hidden h-7 min-w-[28px] items-center justify-center rounded-full bg-[#EFECE6] px-1.5 text-[10px] font-bold tabular-nums text-[#4E4B45] ring-2 ring-white sm:inline-flex dark:bg-[#2B2E2C] dark:text-[#D1CEC7] dark:ring-[#1C1E1D]">
                  +{extraDesktop}
                </span>
              ) : null}
            </div>
          ) : null}
          <span className="hidden text-xs font-semibold text-[#005A70] md:inline dark:text-[#67C6D4]">
            Ver
          </span>
          <ChevronRight
            className="h-4 w-4 text-[#6E6B63] dark:text-[#9E9B93]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </div>
      </Link>
    );
  }

  return (
    <section
      aria-label="Usuarios en línea"
      className={`rounded-2xl border border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D] ${
        compact ? "p-3.5" : "p-4 md:p-5"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
            <span
              className={`absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 ${
                cantidad > 0 ? "motion-safe:animate-ping" : "hidden"
              }`}
            />
            <span
              className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                cantidad > 0
                  ? "bg-emerald-500"
                  : "bg-[#B8B4AA] dark:bg-[#525653]"
              }`}
            />
          </span>
          <h3 className="truncate text-[14.5px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Usuarios en Línea
          </h3>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
            <Radio className="h-3 w-3" strokeWidth={1.75} />
            {presenciaQuery.isLoading
              ? "..."
              : `${cantidad} ${cantidad === 1 ? "conectado" : "conectados"} ahora`}
          </span>
        </div>

        <Link
          href="/usuarios?tab=usuarios"
          className="inline-flex min-h-[34px] items-center gap-1 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
        >
          <span>Ver Usuarios</span>
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
        </Link>
      </div>

      {presenciaQuery.isLoading ? (
        <div className="mt-3 flex gap-2">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-9 w-36 animate-pulse rounded-full bg-[#F2EFE9] dark:bg-[#242725]"
            />
          ))}
        </div>
      ) : usuarios.length === 0 ? (
        <p className="mt-2.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
          No hay otros usuarios con actividad en los últimos 90 segundos.
        </p>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-2">
          {usuarios.slice(0, compact ? 8 : 12).map((u) => (
            <li
              key={u.usuarioId}
              className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-full border border-[#E6E3DC] bg-[#F7F5F0] py-1 pl-1 pr-2.5 dark:border-[#2B2E2C] dark:bg-[#242725]"
            >
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#005A70] text-[10px] font-bold text-white">
                {iniciales(u.nombreCompleto)}
              </span>
              <span className="max-w-[140px] truncate text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {u.nombreCompleto}
              </span>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  u.app === "SAAC"
                    ? "bg-[#E6F1EC] text-[#2D6A4F] dark:bg-[#1E3B2E] dark:text-[#8CC6A8]"
                    : "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                }`}
              >
                {u.app}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
