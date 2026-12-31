"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, HeartHandshake, MessageCircle } from "lucide-react";
import { useState } from "react";
import { formatWhatsAppUrl } from "@sami/contracts";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  AlertaAusenciaItemDto,
  AlertasAusenciasResponseDto,
  AmbitoAlertaAusenciaDto
} from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";

interface AlertasAusenciasBannerProps {
  ambito: AmbitoAlertaAusenciaDto;
  ambitoId: string;
}

export function AlertasAusenciasBanner({
  ambito,
  ambitoId
}: AlertasAusenciasBannerProps) {
  const queryClient = useQueryClient();
  const [expandido, setExpandido] = useState(false);

  const queryKey = samiQueryKeys.alertasAusencias({ ambito, ambitoId });
  const { data } = useQuery({
    queryKey,
    queryFn: () => samiWebApi.listarAlertasAusencias({ ambito, ambitoId }),
    staleTime: 60_000,
    enabled: Boolean(ambitoId)
  });

  const alertas = data?.alertas ?? [];
  if (alertas.length === 0) return null;

  async function marcarAtendido(a: AlertaAusenciaItemDto) {
    const prev =
      queryClient.getQueryData<AlertasAusenciasResponseDto>(queryKey);
    queryClient.setQueryData<AlertasAusenciasResponseDto>(queryKey, (old) => {
      if (!old) return old;
      const next = old.alertas.filter((x) => x.personaId !== a.personaId);
      return { ...old, totalAlertas: next.length, alertas: next };
    });
    try {
      await samiWebApi.gestionarAlertaAusencia({
        ambito: a.ambito,
        ambitoId: a.ambitoId,
        personaId: a.personaId,
        ultimoEncuentroEvaluadoId: a.ultimoEncuentroId,
        accion: "ATENDIDA",
        registrarSeguimientoRn04: false
      });
      void queryClient.invalidateQueries({
        queryKey: samiQueryKeys.alertasAusenciasRoot()
      });
    } catch {
      if (prev) queryClient.setQueryData(queryKey, prev);
    }
  }

  return (
    <div className="rounded-xl border border-[#F3D9A4] bg-[#FEF6E6] px-3.5 py-2.5 dark:border-[#5C411D] dark:bg-[#2B2214]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-sm text-[#7A4704] dark:text-[#FDE68A]">
          <HeartHandshake className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="truncate font-semibold">
            <span className="tabular-nums">{alertas.length}</span>{" "}
            {alertas.length === 1
              ? "persona sugerida para acompañamiento"
              : "personas sugeridas para acompañamiento"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setExpandido((v) => !v)}
          className="min-h-[34px] rounded-lg px-2 text-xs font-semibold text-[#9A5B06] underline-offset-2 hover:underline dark:text-[#FCD34D]"
        >
          {expandido ? "Ocultar" : "Ver detalle"}
        </button>
      </div>

      {expandido ? (
        <ul className="mt-2.5 divide-y divide-[#F3D9A4]/70 border-t border-[#F3D9A4]/70 pt-2 dark:divide-[#5C411D] dark:border-[#5C411D]">
          {alertas.map((a) => {
            const waUrl = a.telefono ? formatWhatsAppUrl(a.telefono) : null;
            return (
              <li
                key={a.personaId}
                className="flex flex-wrap items-center justify-between gap-2 py-1.5"
              >
                <div className="min-w-0 text-xs text-[#7A4704] dark:text-[#FDE68A]">
                  <span className="font-semibold">{a.nombreCompleto}</span> ·{" "}
                  <span className="tabular-nums">
                    {a.rachaAusencias} ausencias seguidas
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white px-2 text-[11px] font-semibold text-[#156A3B] dark:bg-[#1C1E1D] dark:text-[#6EE7A0]"
                    >
                      <MessageCircle className="h-3 w-3" aria-hidden="true" />
                      <span>WhatsApp</span>
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void marcarAtendido(a)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white px-2 text-[11px] font-semibold text-[#4E4B45] dark:bg-[#1C1E1D] dark:text-[#D1CEC7]"
                  >
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    <span>Atendido</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
